// SPDX-License-Identifier: GPL-3.0-or-later
// Relapse profile store, configuration, autoexec directory, and launcher,
// matching relapse-sdk (src/profiles.ts, src/configuration.ts, src/launcher.ts)
// and relapsegtk (src/profiles/store.c, src/profiles/config.c, src/profiles/account.c).

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::BTreeSet;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;

pub fn is_valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 64
        && name != "."
        && name != ".."
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'))
}

pub fn home_dir() -> Result<PathBuf, String> {
    std::env::var_os("HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .ok_or_else(|| "HOME directory is not set.".to_string())
}

pub fn config_directory() -> Result<PathBuf, String> {
    let base = match std::env::var_os("XDG_CONFIG_HOME") {
        Some(v) if !v.is_empty() => {
            let p = PathBuf::from(v);
            if !p.is_absolute() {
                return Err("XDG_CONFIG_HOME must be an absolute path.".into());
            }
            p
        }
        _ => home_dir()?.join(".config"),
    };
    Ok(base.join("relapse"))
}

pub fn data_directory() -> Result<PathBuf, String> {
    let base = match std::env::var_os("XDG_DATA_HOME") {
        Some(v) if !v.is_empty() => {
            let p = PathBuf::from(v);
            if !p.is_absolute() {
                return Err("XDG_DATA_HOME must be an absolute path.".into());
            }
            p
        }
        _ => home_dir()?.join(".local").join("share"),
    };
    Ok(base.join("relapse"))
}

pub fn default_launcher_path() -> Result<PathBuf, String> {
    Ok(home_dir()?.join(".local").join("bin").join("relapse-launcher"))
}

pub fn global_config_path() -> Result<PathBuf, String> {
    Ok(config_directory()?.join("config.json"))
}

pub fn profile_config_path(name: &str) -> Result<PathBuf, String> {
    if !is_valid_name(name) {
        return Err("Invalid profile name.".into());
    }
    Ok(config_directory()?.join("profiles").join(name).join("config.json"))
}

pub fn default_profile_data_dir(name: &str) -> Result<PathBuf, String> {
    if !is_valid_name(name) {
        return Err("Invalid profile name.".into());
    }
    Ok(data_directory()?.join("profiles").join(name))
}

/// Strip // and /* */ JSONC comments outside strings (matching relapse-sdk/src/configuration.ts).
pub fn strip_json_comments(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    let mut quoted = false;
    let mut escaped = false;
    let mut line_comment = false;
    let mut block_comment = false;

    while let Some(c) = chars.next() {
        if line_comment {
            if c == '\n' {
                line_comment = false;
                out.push('\n');
            }
            continue;
        }
        if block_comment {
            if c == '*' && chars.peek() == Some(&'/') {
                chars.next();
                block_comment = false;
            }
            continue;
        }
        if quoted {
            out.push(c);
            if escaped {
                escaped = false;
            } else if c == '\\' {
                escaped = true;
            } else if c == '"' {
                quoted = false;
            }
            continue;
        }
        if c == '"' {
            quoted = true;
            out.push(c);
            continue;
        }
        if c == '/' && chars.peek() == Some(&'/') {
            chars.next();
            line_comment = true;
            continue;
        }
        if c == '/' && chars.peek() == Some(&'*') {
            chars.next();
            block_comment = true;
            continue;
        }
        out.push(c);
    }
    out
}

fn read_json_object(path: &Path) -> Result<Map<String, Value>, String> {
    let raw = match fs::read_to_string(path) {
        Ok(text) => text,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Map::new()),
        Err(e) => return Err(format!("Could not read {}: {e}", path.display())),
    };
    if raw.len() > 1024 * 1024 || raw.as_bytes().contains(&0) {
        return Err("Configuration files must be UTF-8 JSON smaller than 1 MiB.".into());
    }
    let clean = strip_json_comments(&raw);
    let val: Value =
        serde_json::from_str(&clean).map_err(|e| format!("Invalid JSON in {}: {e}", path.display()))?;
    val.as_object()
        .cloned()
        .ok_or_else(|| "Relapse configuration must be a JSON object.".to_string())
}

fn ensure_private_dir(dir: &Path) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
    #[cfg(unix)]
    {
        let _ = fs::set_permissions(dir, fs::Permissions::from_mode(0o700));
    }
    Ok(())
}

fn write_json_object(path: &Path, obj: &Map<String, Value>) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| "Missing configuration parent directory.".to_string())?;
    ensure_private_dir(parent)?;
    let mut encoded = serde_json::to_string_pretty(&Value::Object(obj.clone()))
        .map_err(|e| format!("Could not serialize configuration: {e}"))?;
    encoded.push('\n');

    let mut tmp = tempfile::NamedTempFile::new_in(parent)
        .map_err(|e| format!("Could not create temporary config file: {e}"))?;
    #[cfg(unix)]
    {
        let _ = tmp
            .as_file()
            .set_permissions(fs::Permissions::from_mode(0o600));
    }
    tmp.write_all(encoded.as_bytes())
        .map_err(|e| format!("Could not write configuration: {e}"))?;
    tmp.as_file()
        .sync_all()
        .map_err(|e| format!("Could not sync configuration: {e}"))?;
    tmp.persist(path)
        .map_err(|e| format!("Could not save {}: {}", path.display(), e.error))?;
    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelapseConfig {
    pub default_profile: String,
    pub workspace: String,
    pub autoexec: String,
    pub raknet_enabled: bool,
    pub launcher_path: String,
    pub launcher_exists: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelapseConfigPatch {
    pub default_profile: Option<String>,
    pub workspace: Option<String>,
    pub autoexec: Option<String>,
    pub raknet_enabled: Option<bool>,
}

pub fn read_global_config(launcher_override: Option<&str>) -> Result<RelapseConfig, String> {
    let obj = read_json_object(&global_config_path()?)?;
    let default_profile = obj
        .get("defaultProfile")
        .and_then(Value::as_str)
        .filter(|s| is_valid_name(s))
        .unwrap_or("Default")
        .to_string();
    let default_ws = data_directory()?.join("workspace");
    let default_ae = config_directory()?.join("autoexec");
    let workspace = obj
        .get("workspace")
        .and_then(Value::as_str)
        .filter(|s| Path::new(s).is_absolute())
        .map(str::to_string)
        .unwrap_or_else(|| default_ws.to_string_lossy().into_owned());
    let autoexec = obj
        .get("autoexec")
        .and_then(Value::as_str)
        .filter(|s| Path::new(s).is_absolute())
        .map(str::to_string)
        .unwrap_or_else(|| default_ae.to_string_lossy().into_owned());
    let raknet_enabled = obj
        .get("raknet")
        .and_then(Value::as_object)
        .and_then(|r| r.get("enabled"))
        .and_then(Value::as_bool)
        .unwrap_or(false);

    let launcher = launcher_override
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or(default_launcher_path()?);
    let launcher_exists = launcher.is_file();

    Ok(RelapseConfig {
        default_profile,
        workspace,
        autoexec,
        raknet_enabled,
        launcher_path: launcher.to_string_lossy().into_owned(),
        launcher_exists,
    })
}

pub fn update_global_config(
    patch: RelapseConfigPatch,
    launcher_override: Option<&str>,
) -> Result<RelapseConfig, String> {
    let path = global_config_path()?;
    let mut obj = read_json_object(&path)?;

    if let Some(profile) = patch.default_profile {
        if !is_valid_name(&profile) {
            return Err("Invalid default profile name.".into());
        }
        obj.insert("defaultProfile".into(), Value::String(profile));
    }
    if let Some(ws) = patch.workspace {
        if !Path::new(&ws).is_absolute() {
            return Err("Workspace path must be absolute.".into());
        }
        obj.insert("workspace".into(), Value::String(ws));
    }
    if let Some(ae) = patch.autoexec {
        if !Path::new(&ae).is_absolute() {
            return Err("Autoexec path must be absolute.".into());
        }
        obj.insert("autoexec".into(), Value::String(ae));
    }
    if let Some(enabled) = patch.raknet_enabled {
        let mut raknet = obj
            .get("raknet")
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        raknet.insert("enabled".into(), Value::Bool(enabled));
        obj.insert("raknet".into(), Value::Object(raknet));
    }

    write_json_object(&path, &obj)?;
    read_global_config(launcher_override)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileAccountCache {
    pub user_id: u64,
    pub username: String,
    pub display_name: String,
    pub avatar_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileRecord {
    pub name: String,
    pub data_dir: String,
    pub config_file: String,
    pub is_default: bool,
    pub account: Option<ProfileAccountCache>,
}

pub fn resolve_profile_data_dir(name: &str) -> Result<PathBuf, String> {
    let fallback = default_profile_data_dir(name)?;
    let cfg_path = profile_config_path(name)?;
    if !cfg_path.exists() {
        return Ok(fallback);
    }
    let obj = read_json_object(&cfg_path)?;
    if let Some(dir) = obj.get("dataDir").and_then(Value::as_str) {
        let p = PathBuf::from(dir);
        if p.is_absolute() {
            return Ok(p);
        }
    }
    Ok(fallback)
}

/// Reads optional `<dataDir>/account.json` written by RelapseGtk (never reads cookies).
pub fn read_account_cache(data_dir: &Path) -> Option<ProfileAccountCache> {
    let path = data_dir.join("account.json");
    let raw = fs::read_to_string(path).ok()?;
    if raw.len() > 1024 * 1024 {
        return None;
    }
    let val: Value = serde_json::from_str(&raw).ok()?;
    let obj = val.as_object()?;
    let user_id = obj.get("user_id").and_then(Value::as_u64)?;
    let username = obj.get("username").and_then(Value::as_str)?.to_string();
    let display_name = obj
        .get("display_name")
        .and_then(Value::as_str)
        .unwrap_or(&username)
        .to_string();
    let avatar_data_url = obj
        .get("avatar_png_base64")
        .and_then(Value::as_str)
        .filter(|b64| !b64.is_empty() && b64.len() < 400_000)
        .map(|b64| format!("data:image/png;base64,{b64}"));
    Some(ProfileAccountCache {
        user_id,
        username,
        display_name,
        avatar_data_url,
    })
}

pub fn list_profiles() -> Result<Vec<ProfileRecord>, String> {
    let cfg = read_global_config(None).unwrap_or(RelapseConfig {
        default_profile: "Default".into(),
        workspace: String::new(),
        autoexec: String::new(),
        raknet_enabled: false,
        launcher_path: String::new(),
        launcher_exists: false,
    });
    let mut names = BTreeSet::new();

    for root in [
        config_directory()?.join("profiles"),
        data_directory()?.join("profiles"),
    ] {
        if let Ok(entries) = fs::read_dir(&root) {
            for entry in entries.flatten() {
                if let Some(name) = entry.file_name().to_str() {
                    if is_valid_name(name) && entry.file_type().is_ok_and(|t| t.is_dir()) {
                        names.insert(name.to_string());
                    }
                }
            }
        }
    }
    if names.is_empty() {
        names.insert(cfg.default_profile.clone());
    }

    let mut out = Vec::with_capacity(names.len());
    for name in names {
        let data_dir = resolve_profile_data_dir(&name)?;
        let config_file = profile_config_path(&name)?;
        let account = read_account_cache(&data_dir);
        out.push(ProfileRecord {
            is_default: name == cfg.default_profile,
            name,
            data_dir: data_dir.to_string_lossy().into_owned(),
            config_file: config_file.to_string_lossy().into_owned(),
            account,
        });
    }
    Ok(out)
}

pub fn create_profile(name: &str) -> Result<ProfileRecord, String> {
    if !is_valid_name(name) {
        return Err(
            "Use 1-64 letters, digits, dots, underscores or hyphens (excluding . and ..).".into(),
        );
    }
    let cfg_path = profile_config_path(name)?;
    let data_dir = default_profile_data_dir(name)?;
    if cfg_path.exists() || data_dir.exists() {
        return Err(format!("Profile '{name}' already exists."));
    }
    ensure_private_dir(&data_dir)?;
    let mut obj = Map::new();
    obj.insert(
        "dataDir".into(),
        Value::String(data_dir.to_string_lossy().into_owned()),
    );
    obj.insert("override".into(), Value::Object(Map::new()));
    write_json_object(&cfg_path, &obj)?;

    Ok(ProfileRecord {
        name: name.to_string(),
        data_dir: data_dir.to_string_lossy().into_owned(),
        config_file: cfg_path.to_string_lossy().into_owned(),
        is_default: false,
        account: None,
    })
}

pub fn rename_profile(name: &str, replacement: &str) -> Result<(), String> {
    if !is_valid_name(name) || !is_valid_name(replacement) {
        return Err(
            "Use 1-64 letters, digits, dots, underscores or hyphens (excluding . and ..).".into(),
        );
    }
    if name == replacement {
        return Ok(());
    }
    let old_cfg_dir = config_directory()?.join("profiles").join(name);
    let new_cfg_dir = config_directory()?.join("profiles").join(replacement);
    let old_data_dir = default_profile_data_dir(name)?;
    let new_data_dir = default_profile_data_dir(replacement)?;

    if new_cfg_dir.exists() || new_data_dir.exists() {
        return Err(format!("Profile '{replacement}' already exists."));
    }
    if old_data_dir.exists() {
        fs::rename(&old_data_dir, &new_data_dir)
            .map_err(|e| format!("Could not rename profile data: {e}"))?;
    }
    if old_cfg_dir.exists() {
        if let Err(e) = fs::rename(&old_cfg_dir, &new_cfg_dir) {
            let _ = fs::rename(&new_data_dir, &old_data_dir);
            return Err(format!("Could not rename profile config: {e}"));
        }
        let new_cfg_file = new_cfg_dir.join("config.json");
        if new_cfg_file.is_file() {
            if let Ok(mut obj) = read_json_object(&new_cfg_file) {
                if obj.get("dataDir").and_then(Value::as_str)
                    == Some(&old_data_dir.to_string_lossy())
                {
                    obj.insert(
                        "dataDir".into(),
                        Value::String(new_data_dir.to_string_lossy().into_owned()),
                    );
                    let _ = write_json_object(&new_cfg_file, &obj);
                }
            }
        }
    }
    if let Ok(cfg) = read_global_config(None) {
        if cfg.default_profile == name {
            let _ = update_global_config(
                RelapseConfigPatch {
                    default_profile: Some(replacement.to_string()),
                    workspace: None,
                    autoexec: None,
                    raknet_enabled: None,
                },
                None,
            );
        }
    }
    Ok(())
}

pub fn delete_profile(name: &str) -> Result<(), String> {
    if !is_valid_name(name) {
        return Err("Invalid profile name.".into());
    }
    if name == "Default" {
        return Err("The Default profile cannot be deleted.".into());
    }
    let cfg_dir = config_directory()?.join("profiles").join(name);
    let data_dir = default_profile_data_dir(name)?;
    if cfg_dir.exists() {
        fs::remove_dir_all(&cfg_dir).map_err(|e| format!("Could not remove profile config: {e}"))?;
    }
    if data_dir.exists() {
        fs::remove_dir_all(&data_dir).map_err(|e| format!("Could not remove profile data: {e}"))?;
    }
    Ok(())
}

pub fn validate_join_target(place_id: Option<&str>, job_id: Option<&str>) -> Result<Option<String>, String> {
    let place = place_id.map(str::trim).unwrap_or("");
    let job = job_id.map(str::trim).unwrap_or("");
    if place.is_empty() && !job.is_empty() {
        return Err("A Job ID requires a Place ID.".into());
    }
    if place.is_empty() {
        return Ok(None);
    }
    let parsed: u64 = place
        .parse()
        .map_err(|_| "Place ID must be a positive integer.".to_string())?;
    if parsed == 0 || parsed > i64::MAX as u64 {
        return Err("Place ID must be a positive 64-bit integer.".into());
    }
    if !job.is_empty() {
        let valid_uuid = job.len() == 36
            && job.as_bytes()[8] == b'-'
            && job.as_bytes()[13] == b'-'
            && job.as_bytes()[18] == b'-'
            && job.as_bytes()[23] == b'-'
            && job
                .bytes()
                .enumerate()
                .all(|(i, b)| matches!(i, 8 | 13 | 18 | 23) || b.is_ascii_hexdigit());
        if !valid_uuid {
            return Err("Job ID must be a valid UUID.".into());
        }
        return Ok(Some(format!(
            "roblox://placeId={parsed}&gameInstanceId={job}"
        )));
    }
    Ok(Some(format!("roblox://placeId={parsed}")))
}

pub fn launch_profile(
    profile: &str,
    launcher_override: Option<&str>,
    place_id: Option<&str>,
    job_id: Option<&str>,
) -> Result<u32, String> {
    if !is_valid_name(profile) {
        return Err("Invalid profile name.".into());
    }
    let launcher = launcher_override
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or(default_launcher_path()?);

    if launcher.as_os_str().is_empty() || launcher.to_string_lossy().contains('\0') {
        return Err("Invalid launcher executable.".into());
    }
    if !launcher.is_file() {
        return Err(format!(
            "Relapse launcher not found at {}. Install Relapse or update the launcher path in Settings.",
            launcher.display()
        ));
    }

    let uri = validate_join_target(place_id, job_id)?;

    let mut cmd = Command::new(&launcher);
    cmd.args(["--profile", profile, "--no-launch-ui"]);
    if let Some(target_uri) = uri {
        cmd.arg("--").arg(target_uri);
    }
    cmd.env_remove("LD_PRELOAD")
        .env_remove("LD_AUDIT")
        .env_remove("LD_LIBRARY_PATH")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        unsafe {
            cmd.pre_exec(|| {
                libc::setsid();
                Ok(())
            });
        }
    }

    let child = cmd
        .spawn()
        .map_err(|e| format!("Failed to start {}: {e}", launcher.display()))?;
    crate::launchers::track(profile, child)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoexecFile {
    pub name: String,
    pub path: String,
    pub size: u64,
}

pub fn list_autoexec_files() -> Result<Vec<AutoexecFile>, String> {
    let cfg = read_global_config(None)?;
    let dir = PathBuf::from(&cfg.autoexec);
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut files = Vec::new();
    for entry in fs::read_dir(&dir).map_err(|e| format!("Could not read autoexec folder: {e}"))? {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };
        let path = entry.path();
        if !entry.file_type().is_ok_and(|t| t.is_file()) {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if !matches!(ext.as_str(), "lua" | "luau" | "txt") {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
        files.push(AutoexecFile {
            name,
            path: path.to_string_lossy().into_owned(),
            size,
        });
    }
    files.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(files)
}

pub fn write_autoexec_file(name: &str, content: &str) -> Result<String, String> {
    if name.is_empty()
        || name.len() > 120
        || name.contains('/')
        || name.contains('\\')
        || name == "."
        || name == ".."
    {
        return Err("Invalid autoexec filename.".into());
    }
    let cfg = read_global_config(None)?;
    let dir = PathBuf::from(&cfg.autoexec);
    ensure_private_dir(&dir)?;
    let target = dir.join(name);
    fs::write(&target, content).map_err(|e| format!("Could not write autoexec script: {e}"))?;
    Ok(target.to_string_lossy().into_owned())
}

pub fn remove_autoexec_file(name: &str) -> Result<(), String> {
    if name.is_empty() || name.contains('/') || name.contains('\\') || name == "." || name == ".." {
        return Err("Invalid autoexec filename.".into());
    }
    let cfg = read_global_config(None)?;
    let target = PathBuf::from(&cfg.autoexec).join(name);
    if target.is_file() {
        fs::remove_file(&target).map_err(|e| format!("Could not remove autoexec script: {e}"))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_profile_names() {
        assert!(is_valid_name("Default"));
        assert!(is_valid_name("alt_01-test.x"));
        assert!(!is_valid_name(""));
        assert!(!is_valid_name("."));
        assert!(!is_valid_name(".."));
        assert!(!is_valid_name("a/b"));
        assert!(!is_valid_name("bad name"));
    }

    #[test]
    fn strips_jsonc_comments_safely() {
        let src = "{\n  // comment\n  \"url\": \"https://a//b/*c*/\",\n  /* block */ \"ok\": true\n}";
        let clean = strip_json_comments(src);
        let v: Value = serde_json::from_str(&clean).unwrap();
        assert_eq!(v["url"], "https://a//b/*c*/");
        assert_eq!(v["ok"], true);
    }

    #[test]
    fn validates_join_targets() {
        assert_eq!(
            validate_join_target(Some("12345"), None).unwrap().as_deref(),
            Some("roblox://placeId=12345")
        );
        assert_eq!(
            validate_join_target(
                Some("12345"),
                Some("12345678-1234-1234-1234-123456789abc")
            )
            .unwrap()
            .as_deref(),
            Some("roblox://placeId=12345&gameInstanceId=12345678-1234-1234-1234-123456789abc")
        );
        assert!(validate_join_target(None, Some("12345678-1234-1234-1234-123456789abc")).is_err());
        assert!(validate_join_target(Some("0"), None).is_err());
        assert!(validate_join_target(Some("12345"), Some("not-a-uuid")).is_err());
    }
}
