use reqwest::Client;
use serde::Serialize;
use serde_json::Value;
use std::{
    collections::HashMap,
    fs::{self, File},
    io::{BufRead, BufReader, Seek, SeekFrom},
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
use tauri::{AppHandle, Manager, State};

#[derive(Default, Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    user_id: Option<u64>,
    universe_id: Option<u64>,
    place_id: Option<u64>,
    pid: Option<u32>,
    playing: bool,
    left_game: bool,
}
fn number(line: &str, label: &str) -> Option<u64> {
    let tail = line.split_once(label)?.1.trim_start();
    tail.split(|c: char| !c.is_ascii_digit())
        .next()?
        .parse()
        .ok()
}
impl Session {
    fn event(&mut self, line: &str) {
        if line.contains("leaveUGCGameInternal")
            || line.contains("leaveUGCGame:")
            || line.contains("Disconnect reason received")
            || line.contains("onGameLeaveBegin")
        {
            *self = Self {
                user_id: self.user_id,
                left_game: true,
                ..Self::default()
            };
        }
        // Only the numeric join summary identifies both player and experience.
        // Per-connection disconnects may occur during a teleport.
        if !line.contains("placeid:") || !line.contains("universeid:") {
            return;
        }
        if let (Some(user_id), Some(place), Some(universe)) = (
            number(line, "userid:"),
            number(line, "placeid:"),
            number(line, "universeid:"),
        ) {
            if user_id > 0 && place > 0 && universe > 0 {
                *self = Self {
                    user_id: Some(user_id),
                    place_id: Some(place),
                    universe_id: Some(universe),
                    playing: true,
                    left_game: false,
                    pid: None,
                };
            }
        }
    }
}

#[derive(Default)]
pub struct Reader(HashMap<PathBuf, LogReader>);

#[derive(Default)]
struct LogReader {
    path: PathBuf,
    offset: u64,
    session: Session,
}
impl LogReader {
    fn read(&mut self, path: &Path) -> std::io::Result<Session> {
        let mut file = File::open(path)?;
        let len = file.metadata()?.len();
        if self.path != path || len < self.offset {
            *self = Self {
                path: path.to_owned(),
                ..Default::default()
            }
        }
        file.seek(SeekFrom::Start(self.offset))?;
        let mut input = BufReader::new(file);
        let mut row = Vec::new();
        loop {
            row.clear();
            let n = input.read_until(b'\n', &mut row)?;
            if n == 0 || !row.ends_with(b"\n") {
                break;
            }
            self.offset += n as u64;
            self.session.event(&String::from_utf8_lossy(&row));
        }
        Ok(self.session.clone())
    }
}

fn logs(home: PathBuf) -> PathBuf {
    if cfg!(target_os = "windows") {
        std::env::var_os("LOCALAPPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|| home.join("AppData/Local"))
            .join("Roblox/logs")
    } else if cfg!(target_os = "macos") {
        home.join("Library/Logs/Roblox")
    } else {
        home.join(".var/app/org.vinegarhq.Sober/data/sober/appData/logs")
    }
}
fn player_pid(created: Option<SystemTime>) -> Option<u32> {
    let start = created?.duration_since(UNIX_EPOCH).ok()?.as_secs();
    let mut system = System::new();
    system.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing()
            .without_tasks()
            .with_exe(UpdateKind::OnlyIfNotSet),
    );
    system
        .processes()
        .values()
        .filter(|p| {
            let name = p
                .exe()
                .and_then(Path::file_name)
                .unwrap_or_else(|| p.name())
                .to_string_lossy()
                .to_ascii_lowercase();
            matches!(
                name.as_str(),
                "sober"
                    | "robloxplayerbeta.exe"
                    | "robloxplayer"
                    | "robloxplayerbeta"
                    | "robloxplayer.exe"
            ) && p.start_time() <= start + 3
                && start.saturating_sub(p.start_time()) < 180
        })
        .min_by_key(|p| p.start_time().abs_diff(start))
        .map(|p| p.pid().as_u32())
}
fn profile_logs(data: PathBuf) -> PathBuf {
    data.join("state/app/data/sober/appData/logs")
}

fn newest_player_log(folder: &Path) -> Option<fs::DirEntry> {
    fs::read_dir(folder)
        .ok()?
        .flatten()
        .filter(|entry| {
            let name = entry.file_name().to_string_lossy().to_lowercase();
            name.contains("_player_")
                && name.ends_with(".log")
                && entry.file_type().is_ok_and(|kind| kind.is_file())
        })
        .max_by_key(|e| e.metadata().and_then(|m| m.modified()).ok())
}

#[tauri::command]
pub async fn local_session(app: AppHandle, profile: Option<String>) -> Result<Session, String> {
    use crate::relapse::profiles::{list_profiles, resolve_profile_data_dir};
    tauri::async_runtime::spawn_blocking(move || {
        let mut folders = Vec::new();
        let mut profile_dirs = HashMap::new();
        if let Some(name) = profile {
            let dir = resolve_profile_data_dir(&name)?;
            let folder = profile_logs(dir.clone());
            profile_dirs.insert(folder.clone(), dir);
            folders.push(folder);
        } else {
            // Without a connected row, consider standalone Roblox and all local profiles.
            folders.push(logs(app.path().home_dir().map_err(super::error)?));
            for item in list_profiles().unwrap_or_default() {
                let dir = PathBuf::from(item.data_dir);
                let folder = profile_logs(dir.clone());
                profile_dirs.insert(folder.clone(), dir);
                folders.push(folder);
            }
        }
        let mut logs: Vec<_> = folders
            .into_iter()
            .filter_map(|folder| {
                let log = newest_player_log(&folder)?;
                Some((folder, log))
            })
            .collect();
        logs.sort_by_key(|(_, e)| std::cmp::Reverse(e.metadata().and_then(|m| m.modified()).ok()));
        let state = app.state::<Mutex<Reader>>();
        let mut current = Session::default();
        for (folder, log) in logs {
            let Some(pid) = player_pid(log.metadata().ok().and_then(|m| m.created().ok())) else {
                continue;
            };
            let mut session = state
                .lock()
                .map_err(super::error)?
                .0
                .entry(folder.clone())
                .or_default()
                .read(&log.path())
                .map_err(super::error)?;
            session.pid = Some(pid);
            if session.playing {
                return Ok(session);
            }
            if current.pid.is_none() {
                if let Some(account) = profile_dirs
                    .get(&folder)
                    .and_then(|dir| crate::relapse::profiles::read_account_cache(dir))
                {
                    session.user_id = Some(account.user_id);
                }
                current = session;
            }
        }
        Ok(current)
    })
    .await
    .map_err(super::error)?
}

#[tauri::command]
pub async fn player_name(http: State<'_, Client>, user_id: u64) -> Result<String, String> {
    let row = http
        .get(format!("https://users.roblox.com/v1/users/{user_id}"))
        .send()
        .await
        .map_err(super::error)?
        .error_for_status()
        .map_err(super::error)?
        .json::<Value>()
        .await
        .map_err(super::error)?;
    row["name"]
        .as_str()
        .filter(|s| !s.is_empty() && row["id"] == user_id)
        .map(str::to_owned)
        .ok_or_else(|| "Unknown player".to_string())
}

pub fn http() -> Result<Client, reqwest::Error> {
    Client::builder()
        .timeout(Duration::from_secs(7))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("Relapse/1.0")
        .build()
}
async fn data(request: reqwest::RequestBuilder) -> Result<Value, String> {
    let response = request.send().await.map_err(|_| "Roblox is unreachable")?;
    if !response.status().is_success() {
        return Err(format!("Roblox returned {}", response.status()));
    }
    let json = response
        .json::<Value>()
        .await
        .map_err(|_| "Invalid Roblox response")?;
    json["data"]
        .as_array()
        .and_then(|a| a.first())
        .cloned()
        .ok_or_else(|| "No Roblox result".into())
}
fn thumbnail(row: &Value, target: u64) -> Option<String> {
    if row["targetId"].as_u64() != Some(target) || row["state"] != "Completed" {
        return None;
    }
    row["imageUrl"]
        .as_str()
        .filter(|url| url.starts_with("https://tr.rbxcdn.com/"))
        .map(str::to_owned)
}
async fn resolve_user_id(http: &Client, username: &str) -> Result<u64, String> {
    if username.is_empty()
        || username.len() > 20
        || !username
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_')
    {
        return Err("Invalid username".into());
    }
    data(
        http.post("https://users.roblox.com/v1/usernames/users")
            .json(&serde_json::json!({"usernames":[username],"excludeBannedUsers":false})),
    )
    .await?["id"]
        .as_u64()
        .ok_or_else(|| "Unknown user".into())
}

#[tauri::command]
pub async fn player_avatar(
    http: State<'_, Client>,
    username: Option<String>,
    user_id: Option<u64>,
) -> Result<String, String> {
    let id = match user_id {
        Some(id) if id > 0 => id,
        _ => resolve_user_id(&http, username.as_deref().unwrap_or_default()).await?,
    };
    let row=data(http.get(format!("https://thumbnails.roblox.com/v1/users/avatar?userIds={id}&size=420x420&format=Png&isCircular=false"))).await?;
    thumbnail(&row, id).ok_or_else(|| "Avatar pending".into())
}
#[tauri::command]
pub async fn experience(http: State<'_, Client>, universe_id: u64) -> Result<Value, String> {
    let (game, icon) = tokio::join!(
        data(http.get(format!("https://games.roblox.com/v1/games?universeIds={universe_id}"))),
        data(http.get(format!("https://thumbnails.roblox.com/v1/games/icons?universeIds={universe_id}&size=420x420&format=Png&isCircular=false")))
    );
    if game.is_err() && icon.is_err() {
        return Err("Experience unavailable".into());
    }
    let name = game
        .ok()
        .filter(|r| r["id"] == universe_id)
        .and_then(|r| r["name"].as_str().map(str::to_owned));
    let image = icon.ok().and_then(|r| thumbnail(&r, universe_id));
    Ok(serde_json::json!({"name":name,"icon":image}))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    #[test]
    fn session_changes() {
        let mut reader = LogReader::default();
        let mut file = tempfile::NamedTempFile::new().unwrap();
        writeln!(file, "placeid:123, userid:42, universeid:456,").unwrap();
        let a = reader.read(file.path()).unwrap();
        assert!(a.playing);
        assert_eq!(a.universe_id, Some(456));
        write!(file, "placeid:222, userid:42, universeid:").unwrap();
        assert_eq!(reader.read(file.path()).unwrap(), a);
        writeln!(file, "789,").unwrap();
        let b = reader.read(file.path()).unwrap();
        assert_eq!(b.place_id, Some(222));
        assert_eq!(b.universe_id, Some(789));
        writeln!(file, "leaveUGCGameInternal").unwrap();
        let idle = reader.read(file.path()).unwrap();
        assert!(!idle.playing);
        assert!(idle.left_game);
        assert_eq!(idle.universe_id, None);
        assert_eq!(idle.place_id, None);
        writeln!(file, "placeid:2, userid:5, universeid:3,").unwrap();
        let switched = reader.read(file.path()).unwrap();
        assert_eq!(switched.user_id, Some(5));
        assert_eq!(switched.universe_id, Some(3));
        assert!(switched.playing);
        assert!(!switched.left_game);
    }
    #[test]
    fn rejects_foreign_thumbnails() {
        let row = serde_json::json!({"targetId":1,"state":"Completed","imageUrl":"https://example.com/file"});
        assert!(thumbnail(&row, 1).is_none());
    }
}
