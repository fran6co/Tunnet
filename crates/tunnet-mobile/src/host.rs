//! The one agent session of a host process, shared by every platform bridge.

use std::sync::{Arc, Mutex};

use anyhow::Result;
use tunnet_agent::{AgentErrorKind, LatestSlot, WireNativeResult};

use crate::session::AgentSession;

static SESSION: Mutex<Option<AgentSession>> = Mutex::new(None);

pub(crate) enum Started {
    Created,
    Attached,
}

/// Start the agent, or attach to the one already running in this process.
pub(crate) fn start(state_dir: &str, device_name: &str) -> Result<(Started, Arc<LatestSlot>)> {
    let mut guard = SESSION.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(session) = guard.as_ref() {
        return Ok((Started::Attached, session.latest().clone()));
    }
    let session = AgentSession::start(state_dir, device_name)?;
    let latest = session.latest().clone();
    *guard = Some(session);
    Ok((Started::Created, latest))
}

#[cfg(target_os = "ios")]
pub(crate) fn latest() -> Option<Arc<LatestSlot>> {
    let guard = SESSION.lock().unwrap_or_else(|e| e.into_inner());
    guard.as_ref().map(|session| session.latest().clone())
}

pub(crate) fn stop() {
    let session = SESSION.lock().unwrap_or_else(|e| e.into_inner()).take();
    if let Some(session) = session {
        session.stop();
    }
}

/// Run one encoded `Command` to completion and return its encoded
/// `NativeResult`. Blocks the calling thread, which must not be a runtime
/// worker.
pub(crate) fn command(request: &[u8]) -> Vec<u8> {
    let stopped =
        || WireNativeResult::err(AgentErrorKind::Stopped, "agent is not running").to_vec();
    let (handle, executor) = {
        let guard = SESSION.lock().unwrap_or_else(|e| e.into_inner());
        let Some(session) = guard.as_ref() else {
            return stopped();
        };
        (session.handle().clone(), session.runtime_handle())
    };
    let request = request.to_vec();
    let (tx, rx) = tokio::sync::oneshot::channel();
    let spawned = executor.spawn(async move {
        let _ = tx.send(handle.dispatch(&request).await);
    });
    match (spawned, rx.blocking_recv()) {
        (Some(_), Ok(result)) => result,
        _ => stopped(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `Command { join: Join { invite_code: "" } }`.
    const JOIN_WITH_EMPTY_INVITE: &[u8] = &[0x0a, 0x00];

    fn stopped() -> Vec<u8> {
        WireNativeResult::err(AgentErrorKind::Stopped, "agent is not running").to_vec()
    }

    // One test: the session is process-wide, so the cases must run in order.
    #[test]
    fn commands_reach_the_agent_only_while_a_session_runs() {
        assert_eq!(command(JOIN_WITH_EMPTY_INVITE), stopped());

        let dir = tempfile::tempdir().expect("tempdir");
        let state_dir = dir.path().to_str().expect("utf-8 path");
        let (started, _) = start(state_dir, "host-device").expect("start");
        assert!(matches!(started, Started::Created));
        let (started, _) = start(state_dir, "host-device").expect("attach");
        assert!(matches!(started, Started::Attached));

        assert_eq!(
            command(JOIN_WITH_EMPTY_INVITE),
            WireNativeResult::err(AgentErrorKind::InvalidRequest, "invite code is empty").to_vec()
        );
        assert_eq!(
            command(&[]),
            WireNativeResult::err(
                AgentErrorKind::InvalidRequest,
                "command carries no operation"
            )
            .to_vec()
        );
        assert_eq!(
            command(&[0xff]),
            WireNativeResult::err(
                AgentErrorKind::InvalidRequest,
                "malformed command: failed to decode Protobuf message: invalid varint"
            )
            .to_vec()
        );

        stop();
        assert_eq!(command(JOIN_WITH_EMPTY_INVITE), stopped());
    }
}
