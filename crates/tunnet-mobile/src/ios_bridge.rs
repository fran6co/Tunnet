//! C ABI for the iOS Packet Tunnel extension. The contract, including
//! ownership and threading, is `include/tunnet_mobile.h`.

use std::ffi::{CStr, CString, c_char, c_void};
use std::os::fd::{FromRawFd, OwnedFd};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result, bail};
use tunnet_agent::host_tun::{self, TunProvider, TunRequest};
use tunnet_agent::{
    AgentErrorKind, PlatformSealer, SealError, SealErrorKind, SlotWait, WireNativeResult,
    set_platform_sealer,
};

use crate::host;

const SEAL_OVERHEAD: usize = 256;

#[repr(C)]
pub struct TunnetBuf {
    ptr: *mut u8,
    len: usize,
}

impl TunnetBuf {
    const EMPTY: Self = Self {
        ptr: std::ptr::null_mut(),
        len: 0,
    };

    fn new(bytes: Vec<u8>) -> Self {
        if bytes.is_empty() {
            return Self::EMPTY;
        }
        let boxed = bytes.into_boxed_slice();
        let len = boxed.len();
        Self {
            ptr: Box::into_raw(boxed).cast(),
            len,
        }
    }
}

#[repr(C)]
pub struct TunnetRoute {
    destination: *const c_char,
    mask: *const c_char,
}

#[repr(C)]
pub struct TunnetTunRequest {
    addresses: *const *const c_char,
    addresses_len: usize,
    routes: *const TunnetRoute,
    routes_len: usize,
    dns: *const *const c_char,
    dns_len: usize,
    mtu: u16,
}

type SealFn = extern "C" fn(*mut c_void, *const u8, usize, *mut u8, usize) -> i32;

#[repr(C)]
#[derive(Clone, Copy)]
pub struct TunnetHost {
    ctx: *mut c_void,
    establish: extern "C" fn(*mut c_void, *const TunnetTunRequest) -> i32,
    release: extern "C" fn(*mut c_void),
    wrap: SealFn,
    unwrap: SealFn,
}

// SAFETY: the header requires the callbacks to be thread-safe and `ctx` to
// outlive the session.
unsafe impl Send for TunnetHost {}
unsafe impl Sync for TunnetHost {}

#[repr(C)]
pub enum TunnetWait {
    Snapshot = 0,
    TimedOut = 1,
    Stopped = 2,
}

fn c_strings(items: impl Iterator<Item = String>) -> Vec<CString> {
    // Formatted addresses contain no NUL.
    items
        .map(|item| CString::new(item).unwrap_or_default())
        .collect()
}

fn pointers(strings: &[CString]) -> Vec<*const c_char> {
    strings.iter().map(|s| s.as_ptr()).collect()
}

impl TunProvider for TunnetHost {
    fn establish(&self, request: TunRequest) -> Result<OwnedFd> {
        let addresses = c_strings(request.addrs.iter().map(|a| a.to_string()));
        let destinations = c_strings(request.routes.iter().map(|r| r.network().to_string()));
        let masks = c_strings(request.routes.iter().map(|r| r.netmask().to_string()));
        let dns = c_strings(request.dns.iter().map(|d| d.to_string()));

        let address_ptrs = pointers(&addresses);
        let dns_ptrs = pointers(&dns);
        let routes: Vec<TunnetRoute> = destinations
            .iter()
            .zip(&masks)
            .map(|(destination, mask)| TunnetRoute {
                destination: destination.as_ptr(),
                mask: mask.as_ptr(),
            })
            .collect();

        let fd = (self.establish)(
            self.ctx,
            &TunnetTunRequest {
                addresses: address_ptrs.as_ptr(),
                addresses_len: address_ptrs.len(),
                routes: routes.as_ptr(),
                routes_len: routes.len(),
                dns: dns_ptrs.as_ptr(),
                dns_len: dns_ptrs.len(),
                mtu: request.mtu,
            },
        );
        if fd < 0 {
            bail!("the Packet Tunnel provider could not establish a tunnel");
        }
        // SAFETY: the host returns a descriptor it dup'd for the agent; nothing
        // else closes it.
        Ok(unsafe { OwnedFd::from_raw_fd(fd) })
    }

    fn release(&self) {
        (self.release)(self.ctx);
    }
}

fn seal_kind(code: i32) -> SealErrorKind {
    match code {
        1 => SealErrorKind::KeyUnavailable,
        2 => SealErrorKind::KeyInvalidated,
        3 => SealErrorKind::CiphertextInvalid,
        4 => SealErrorKind::DecryptFailed,
        6 => SealErrorKind::Unsupported,
        _ => SealErrorKind::OperationFailed,
    }
}

impl TunnetHost {
    fn seal(&self, call: SealFn, input: &[u8], cap: usize) -> Result<Vec<u8>, SealError> {
        let mut output = vec![0u8; cap];
        let written = call(
            self.ctx,
            input.as_ptr(),
            input.len(),
            output.as_mut_ptr(),
            output.len(),
        );
        match usize::try_from(written) {
            Ok(len) if len <= cap => {
                output.truncate(len);
                Ok(output)
            }
            Ok(_) => Err(SealError::new(
                SealErrorKind::OperationFailed,
                "host sealer overran its output buffer",
            )),
            Err(_) => Err(SealError::new(
                seal_kind(written.saturating_neg()),
                "host sealer failed",
            )),
        }
    }
}

impl PlatformSealer for TunnetHost {
    fn wrap(&self, plaintext: &[u8]) -> Result<Vec<u8>, SealError> {
        self.seal(self.wrap, plaintext, plaintext.len() + SEAL_OVERHEAD)
    }

    fn unwrap(&self, wrapped: &[u8]) -> Result<Vec<u8>, SealError> {
        self.seal(self.unwrap, wrapped, wrapped.len())
    }
}

fn init_logging() {
    use std::sync::Once;
    use tracing_subscriber::layer::SubscriberExt;
    use tracing_subscriber::util::SubscriberInitExt;

    static ONCE: Once = Once::new();
    ONCE.call_once(|| {
        let filter = tracing_subscriber::EnvFilter::new(
            "info,tunnet_agent=debug,tunnet_core=debug,tunnet_mobile=debug",
        );
        let _ = tracing_subscriber::registry()
            .with(filter)
            .with(tracing_oslog::OsLogger::new("io.tunnet", "agent"))
            .try_init();
    });
}

/// # Safety
/// `ptr` is a NUL-terminated string valid for the call.
unsafe fn read_str<'a>(ptr: *const c_char, what: &str) -> Result<&'a str> {
    if ptr.is_null() {
        bail!("{what} is null");
    }
    unsafe { CStr::from_ptr(ptr) }
        .to_str()
        .with_context(|| format!("{what} is not UTF-8"))
}

fn start(state_dir: *const c_char, device_name: *const c_char, host: TunnetHost) -> Result<()> {
    init_logging();
    // SAFETY: the header requires both to be valid C strings.
    let state_dir = unsafe { read_str(state_dir, "state dir") }?;
    let device_name = unsafe { read_str(device_name, "device name") }?;

    // Multicast in an extension needs an entitlement Apple grants per app, so
    // the agent must not start mDNS discovery.
    tunnet_agent::set_lan_available(false);
    host_tun::set_provider(Box::new(host));
    set_platform_sealer(Arc::new(host));
    if let Err(e) = host::start(state_dir, device_name) {
        host_tun::clear_provider();
        return Err(e);
    }
    Ok(())
}

/// # Safety
/// See `tunnet_start` in `include/tunnet_mobile.h`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn tunnet_start(
    state_dir: *const c_char,
    device_name: *const c_char,
    host: TunnetHost,
) -> *mut c_char {
    let message = match catch_unwind(AssertUnwindSafe(|| start(state_dir, device_name, host))) {
        Ok(Ok(())) => return std::ptr::null_mut(),
        Ok(Err(e)) => format!("{e:#}"),
        Err(_) => "agent start panicked".to_string(),
    };
    tracing::error!(%message, "tunnet_start failed");
    CString::new(message.replace('\0', " "))
        .unwrap_or_default()
        .into_raw()
}

#[unsafe(no_mangle)]
pub extern "C" fn tunnet_stop() {
    let _ = catch_unwind(|| {
        host_tun::clear_provider();
        host::stop();
    });
}

/// # Safety
/// See `tunnet_command` in `include/tunnet_mobile.h`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn tunnet_command(request: *const u8, request_len: usize) -> TunnetBuf {
    let result = catch_unwind(|| {
        let request = if request.is_null() {
            &[]
        } else {
            // SAFETY: the caller passes `request_len` readable bytes.
            unsafe { std::slice::from_raw_parts(request, request_len) }
        };
        host::command(request)
    });
    TunnetBuf::new(result.unwrap_or_else(|_| {
        WireNativeResult::err(AgentErrorKind::Internal, "command panicked").to_vec()
    }))
}

/// # Safety
/// See `tunnet_snapshot_wait` in `include/tunnet_mobile.h`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn tunnet_snapshot_wait(
    seen: u64,
    timeout_ms: u32,
    seq: *mut u64,
    snapshot: *mut TunnetBuf,
) -> TunnetWait {
    let waited = catch_unwind(|| {
        host::latest().map(|latest| {
            latest.wait_after_timeout(seen, Duration::from_millis(u64::from(timeout_ms)))
        })
    });
    match waited {
        Ok(Some(SlotWait::Payload(next, bytes))) => {
            // SAFETY: the caller passes two writable out-pointers.
            unsafe {
                *seq = next;
                *snapshot = TunnetBuf::new(bytes.to_vec());
            }
            TunnetWait::Snapshot
        }
        Ok(Some(SlotWait::TimedOut)) => TunnetWait::TimedOut,
        Ok(Some(SlotWait::Closed) | None) | Err(_) => TunnetWait::Stopped,
    }
}

/// # Safety
/// `buf` came from this library and is freed once.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn tunnet_buf_free(buf: TunnetBuf) {
    if !buf.ptr.is_null() {
        // SAFETY: `TunnetBuf::new` produced this pointer and length from a
        // boxed slice.
        drop(unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(buf.ptr, buf.len)) });
    }
}

/// # Safety
/// `message` came from `tunnet_start` and is freed once.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn tunnet_string_free(message: *mut c_char) {
    if !message.is_null() {
        // SAFETY: `tunnet_start` produced this pointer with `CString::into_raw`.
        drop(unsafe { CString::from_raw(message) });
    }
}
