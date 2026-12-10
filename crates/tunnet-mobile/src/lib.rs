//! Tunnet agent embedded in a mobile app process.
//!
//! The agent normally runs as a privileged daemon. On Android that is
//! impossible: an app cannot spawn a daemon, open a TUN, or write system routes.
//! Instead the whole agent runs in-process inside the app's `VpnService`, which
//! supplies the tunnel and owns the routing table.
//!
//! Three layers, split so the platform-free part stays testable on the host:
//!
//! * [`session`] - owns the tokio executor around [`tunnet_agent::AgentRuntime`].
//! * `host` - the process-wide session and its command entry point.
//! * `jni_bridge` - the `Java_..._native*` exports and the `TunProvider` that
//!   calls back into `VpnService.Builder`. Android-only.
//!
//! The app never speaks the mesh protocol. It hosts the agent and drives it
//! through the in-process runtime handle.

#[cfg_attr(not(target_os = "android"), allow(dead_code))]
mod host;
pub mod session;

#[cfg(target_os = "android")]
mod jni_bridge;

pub use session::AgentSession;
