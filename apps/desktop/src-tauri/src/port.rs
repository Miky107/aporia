//! Loopback ports and the per-launch API token. The token lives for one app session and is never persisted (ADR-046).

use std::net::TcpListener;

/// Reserves two free loopback ports: the API and its metrics listener.
/// The first listener is still open when the second bind runs, so the OS cannot hand out the same port twice.
pub fn free_loopback_ports() -> Result<(u16, u16), String> {
    let api = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| format!("reserve API port: {e}"))?;
    let metrics = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| format!("reserve metrics port: {e}"))?;
    let api_port = api.local_addr().map_err(|e| format!("API port address: {e}"))?.port();
    let metrics_port = metrics.local_addr().map_err(|e| format!("metrics port address: {e}"))?.port();
    Ok((api_port, metrics_port))
}

/// 256 bits from the OS CSPRNG, hex encoded.
pub fn random_token() -> Result<String, String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|e| format!("token generation failed: {e}"))?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}
