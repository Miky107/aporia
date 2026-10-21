//! Readiness probe for the sidecar. It speaks raw HTTP over loopback, so it needs no HTTP client dependency.
//! apps/api has no /health route yet, so any HTTP/1.x status below 500 proves that the listener is up.

use std::time::{Duration, Instant};

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::time::{sleep, timeout};

const PROBE_INTERVAL: Duration = Duration::from_millis(250);
const PROBE_IO_TIMEOUT: Duration = Duration::from_secs(1);
const REQUEST: &[u8] = b"GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n";

/// Polls the API on `port` until it answers or `limit` elapses.
pub async fn wait_ready(port: u16, limit: Duration) -> Result<(), String> {
    let deadline = Instant::now() + limit;
    loop {
        if probe_once(port).await {
            return Ok(());
        }
        if Instant::now() >= deadline {
            return Err(format!(
                "the API did not answer on 127.0.0.1:{port} within {}s",
                limit.as_secs()
            ));
        }
        sleep(PROBE_INTERVAL).await;
    }
}

async fn probe_once(port: u16) -> bool {
    let connect = timeout(PROBE_IO_TIMEOUT, TcpStream::connect(("127.0.0.1", port)));
    let Ok(Ok(mut stream)) = connect.await else {
        return false;
    };
    if stream.write_all(REQUEST).await.is_err() {
        return false;
    }
    let mut head = [0u8; 64];
    let Ok(Ok(read)) = timeout(PROBE_IO_TIMEOUT, stream.read(&mut head)).await else {
        return false;
    };
    status_below_500(&head[..read])
}

/// Reads the status code from an `HTTP/1.x NNN` status line.
fn status_below_500(head: &[u8]) -> bool {
    let text = String::from_utf8_lossy(head);
    let mut parts = text.split_whitespace();
    let (Some(version), Some(code)) = (parts.next(), parts.next()) else {
        return false;
    };
    version.starts_with("HTTP/1.") && code.parse::<u16>().is_ok_and(|status| status < 500)
}

#[cfg(test)]
mod tests {
    use super::status_below_500;

    #[test]
    fn treats_client_and_success_statuses_as_up() {
        assert!(status_below_500(b"HTTP/1.1 200 OK\r\n"));
        assert!(status_below_500(b"HTTP/1.1 404 Not Found\r\n"));
        assert!(status_below_500(b"HTTP/1.1 401 Unauthorized\r\n"));
    }

    #[test]
    fn treats_server_errors_and_garbage_as_down() {
        assert!(!status_below_500(b"HTTP/1.1 503 Service Unavailable\r\n"));
        assert!(!status_below_500(b""));
        assert!(!status_below_500(b"SSH-2.0-OpenSSH\r\n"));
    }
}
