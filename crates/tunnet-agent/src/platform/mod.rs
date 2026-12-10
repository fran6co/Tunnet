//! Embedder-installed OS capabilities. Mesh and routing policy stay in the agent.

#[cfg(any(host_tun, all(test, unix)))]
pub mod tun;
