// SPDX-License-Identifier: GPL-3.0-or-later
// Relapse Unix domain socket transport (length-prefixed UTF-8 JSON framing),
// matching relapse-sdk (src/internal/transport.ts) and relapsegtk (src/socket/transport.c).

#[cfg(unix)]
use std::path::{Path, PathBuf};
#[cfg(unix)]
use std::time::Duration;

#[cfg(unix)]
use serde_json::{json, Value};
#[cfg(unix)]
use tokio::io::{AsyncReadExt, AsyncWriteExt};
#[cfg(unix)]
use tokio::net::unix::{OwnedReadHalf, OwnedWriteHalf};
#[cfg(unix)]
use tokio::net::UnixStream;
#[cfg(unix)]
use tokio::time::timeout;

pub const PROTOCOL_VERSION: u64 = 1;
pub const MAX_MESSAGE_BYTES: usize = 16 * 1024 * 1024;
pub const OPENING_TIMEOUT_MS: u64 = 5_000;

pub fn valid_channel_name(channel: &str) -> bool {
    !channel.is_empty()
        && channel.len() <= 255
        && channel.bytes().all(|b| b >= 0x20 && b != 0x7f)
}

#[cfg(unix)]
pub struct ChannelReader {
    reader: OwnedReadHalf,
    max_message_bytes: usize,
}

#[cfg(unix)]
pub struct ChannelWriter {
    writer: OwnedWriteHalf,
    max_message_bytes: usize,
}

#[cfg(unix)]
pub struct OpenedChannel {
    pub reader: ChannelReader,
    pub writer: ChannelWriter,
    #[cfg_attr(not(test), allow(dead_code))]
    pub max_message_bytes: usize,
    pub peer_pid: Option<u32>,
}

#[cfg(unix)]
async fn write_frame<W: AsyncWriteExt + Unpin>(
    writer: &mut W,
    body: &[u8],
    max_bytes: usize,
) -> Result<(), String> {
    if body.is_empty() || body.len() > max_bytes {
        return Err(format!("Message exceeds {max_bytes} bytes."));
    }
    let len = u32::try_from(body.len()).map_err(|_| "Frame length overflow".to_string())?;
    writer
        .write_all(&len.to_be_bytes())
        .await
        .map_err(|e| format!("Socket write failed: {e}"))?;
    writer
        .write_all(body)
        .await
        .map_err(|e| format!("Socket write failed: {e}"))?;
    writer
        .flush()
        .await
        .map_err(|e| format!("Socket flush failed: {e}"))?;
    Ok(())
}

#[cfg(unix)]
async fn read_frame<R: AsyncReadExt + Unpin>(
    reader: &mut R,
    max_bytes: usize,
) -> Result<Value, String> {
    let mut header = [0u8; 4];
    reader
        .read_exact(&mut header)
        .await
        .map_err(|e| format!("Socket closed: {e}"))?;
    let size = u32::from_be_bytes(header) as usize;
    if size == 0 || size > max_bytes {
        return Err("Invalid channel frame length.".into());
    }
    let mut body = vec![0u8; size];
    reader
        .read_exact(&mut body)
        .await
        .map_err(|e| format!("Socket closed: {e}"))?;
    if body.contains(&0) {
        return Err("Unexpected NUL byte in channel frame.".into());
    }
    let text =
        std::str::from_utf8(&body).map_err(|_| "Expected a UTF-8 JSON message.".to_string())?;
    serde_json::from_str::<Value>(text).map_err(|_| "Expected a UTF-8 JSON message.".to_string())
}

#[cfg(unix)]
impl ChannelReader {
    pub async fn read_json(&mut self) -> Result<Value, String> {
        read_frame(&mut self.reader, self.max_message_bytes).await
    }
}

#[cfg(unix)]
impl ChannelWriter {
    pub async fn send_json(&mut self, value: &Value) -> Result<(), String> {
        let body = serde_json::to_vec(value).map_err(|e| format!("JSON encode error: {e}"))?;
        write_frame(&mut self.writer, &body, self.max_message_bytes).await
    }
}

#[cfg(unix)]
pub async fn connect_channel(
    socket_path: &Path,
    channel: &str,
    timeout_ms: u64,
) -> Result<OpenedChannel, String> {
    if !socket_path.is_absolute() {
        return Err("Unix socket path must be absolute.".into());
    }
    if !valid_channel_name(channel) {
        return Err("Invalid channel name.".into());
    }
    let dur = Duration::from_millis(timeout_ms.max(100));
    let mut stream = timeout(dur, UnixStream::connect(socket_path))
        .await
        .map_err(|_| "Connection timed out.".to_string())?
        .map_err(|e| format!("Could not connect to Relapse: {e}"))?;

    let peer_pid = match stream.peer_cred() {
        Ok(cred) => {
            let my_uid = unsafe { libc::geteuid() };
            if cred.uid() != my_uid {
                return Err("Relapse socket peer belongs to a different user.".into());
            }
            cred.pid().and_then(|p| u32::try_from(p).ok())
        }
        Err(_) => None,
    };

    let opening = serde_json::to_vec(&json!({
        "version": PROTOCOL_VERSION,
        "channel": channel,
    }))
    .map_err(|e| e.to_string())?;

    timeout(dur, write_frame(&mut stream, &opening, MAX_MESSAGE_BYTES))
        .await
        .map_err(|_| "Channel handshake write timed out.".to_string())??;

    let handshake = timeout(dur, read_frame(&mut stream, MAX_MESSAGE_BYTES))
        .await
        .map_err(|_| "Channel handshake timed out.".to_string())??;

    let obj = handshake
        .as_object()
        .ok_or_else(|| "Expected a channel handshake response.".to_string())?;
    let ok = obj
        .get("ok")
        .and_then(Value::as_bool)
        .ok_or_else(|| "Expected a channel handshake response.".to_string())?;
    if !ok {
        let detail = obj
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("Channel rejected.");
        return Err(detail.to_string());
    }
    let version = obj.get("version").and_then(Value::as_u64).unwrap_or(0);
    let remote_max = obj
        .get("max_message_bytes")
        .and_then(Value::as_u64)
        .unwrap_or(0);
    if version != PROTOCOL_VERSION || remote_max == 0 || remote_max > u32::MAX as u64 {
        return Err("Unsupported channel version or invalid message limit.".into());
    }
    let max_message_bytes = (remote_max as usize).min(MAX_MESSAGE_BYTES);
    let (reader, writer) = stream.into_split();
    Ok(OpenedChannel {
        reader: ChannelReader {
            reader,
            max_message_bytes,
        },
        writer: ChannelWriter {
            writer,
            max_message_bytes,
        },
        max_message_bytes,
        peer_pid,
    })
}

#[cfg(unix)]
pub fn discover_socket_paths(directory: &Path) -> Vec<PathBuf> {
    use std::os::unix::fs::{FileTypeExt, MetadataExt};
    let Ok(entries) = std::fs::read_dir(directory) else {
        return Vec::new();
    };
    let my_uid = unsafe { libc::geteuid() };
    let mut paths = Vec::new();
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(name_str) = name.to_str() else {
            continue;
        };
        let is_match = if name_str == "relapse.sock" {
            true
        } else if let Some(rest) = name_str.strip_prefix("relapse-") {
            rest.strip_suffix(".sock")
                .is_some_and(super::profiles::is_valid_name)
        } else {
            false
        };
        if !is_match {
            continue;
        }
        let path = entry.path();
        let Ok(meta) = std::fs::symlink_metadata(&path) else {
            continue;
        };
        if meta.file_type().is_socket() && meta.uid() == my_uid {
            paths.push(path);
        }
    }
    paths.sort();
    paths
}

#[cfg(not(unix))]
pub fn discover_socket_paths(_directory: &std::path::Path) -> Vec<std::path::PathBuf> {
    Vec::new()
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use tokio::net::UnixListener;

    #[tokio::test]
    async fn handshake_and_frame_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let sock = dir.path().join("relapse-Test.sock");
        let listener = UnixListener::bind(&sock).unwrap();

        let server = tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.unwrap();
            let req = read_frame(&mut stream, MAX_MESSAGE_BYTES).await.unwrap();
            assert_eq!(req["version"], 1);
            assert_eq!(req["channel"], "@main");
            let resp = serde_json::to_vec(&json!({
                "ok": true,
                "version": 1,
                "max_message_bytes": 65536
            }))
            .unwrap();
            write_frame(&mut stream, &resp, MAX_MESSAGE_BYTES)
                .await
                .unwrap();

            let hello = serde_json::to_vec(&json!({
                "type": "hello",
                "pid": 1234,
                "profile": "Test",
                "ready": true,
                "session": 1
            }))
            .unwrap();
            write_frame(&mut stream, &hello, 65536).await.unwrap();

            let msg = read_frame(&mut stream, 65536).await.unwrap();
            assert_eq!(msg["op"], "execute");
        });

        let mut ch = connect_channel(&sock, "@main", 2000).await.unwrap();
        assert_eq!(ch.max_message_bytes, 65536);
        let hello = ch.reader.read_json().await.unwrap();
        assert_eq!(hello["type"], "hello");
        assert_eq!(hello["profile"], "Test");
        ch.writer
            .send_json(&json!({
                "op": "execute",
                "script_id": 1,
                "session": 1,
                "source": "print('hi')"
            }))
            .await
            .unwrap();
        server.await.unwrap();
    }

    #[test]
    fn channel_name_validation() {
        assert!(valid_channel_name("@main"));
        assert!(valid_channel_name("relapsegtk.session.v2"));
        assert!(!valid_channel_name(""));
        assert!(!valid_channel_name("bad\nname"));
    }
}
