use reqwest::Client;
use serde::Serialize;
use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitResult {
    pub ok: bool,
    pub branch: Option<String>,
    pub output: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepoItem {
    pub full_name: String,
    pub description: String,
    pub stars: u64,
    pub language: String,
    pub default_branch: String,
    pub html_url: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepoFile {
    pub path: String,
    pub size: u64,
    pub raw_url: String,
}

fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    let (chunks, rem) = input.as_chunks::<3>();
    for chunk in chunks {
        let n = ((chunk[0] as u32) << 16) | ((chunk[1] as u32) << 8) | (chunk[2] as u32);
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(TABLE[((n >> 6) & 63) as usize] as char);
        out.push(TABLE[(n & 63) as usize] as char);
    }
    if rem.len() == 1 {
        let n = (rem[0] as u32) << 16;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push('=');
        out.push('=');
    } else if rem.len() == 2 {
        let n = ((rem[0] as u32) << 16) | ((rem[1] as u32) << 8);
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(TABLE[((n >> 6) & 63) as usize] as char);
        out.push('=');
    }
    out
}

fn image_mime(path: &Path) -> Option<&'static str> {
    match path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "webp" => Some("image/webp"),
        "gif" => Some("image/gif"),
        "svg" => Some("image/svg+xml"),
        _ => None,
    }
}

fn valid_segment(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 100
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
        && !s.contains("..")
}

fn allowed_raw_url(url: &str) -> bool {
    url.starts_with("https://raw.githubusercontent.com/")
        || url.starts_with("https://gist.githubusercontent.com/")
}

fn git_args<'a>(action: &str, message: &'a str) -> Result<Vec<&'a str>, String> {
    match action {
        "status" => Ok(vec!["status", "--short", "--branch"]),
        "diff" => Ok(vec!["diff", "--stat"]),
        "diff_full" => Ok(vec!["diff"]),
        "log" => Ok(vec!["log", "-n", "12", "--oneline", "--decorate"]),
        "branch" => Ok(vec!["branch", "-a"]),
        "init" => Ok(vec!["init"]),
        "add_all" => Ok(vec!["add", "-A"]),
        "commit" => {
            if message.trim().is_empty() {
                return Err("Enter a commit message first.".into());
            }
            Ok(vec!["commit", "-m", message.trim()])
        }
        "pull" => Ok(vec!["pull", "--ff-only"]),
        "push" => Ok(vec!["push"]),
        _ => Err("Unsupported Git action.".into()),
    }
}

#[tauri::command]
pub async fn git_action(
    app: AppHandle,
    dir: PathBuf,
    action: String,
    message: Option<String>,
) -> Result<GitResult, String> {
    let root = super::checked(&app, &dir)?;
    if !root.is_dir() {
        return Err("Open a local workspace folder to use Git.".into());
    }
    let msg = message.unwrap_or_default();
    let owned_args: Vec<String> = git_args(&action, &msg)?
        .into_iter()
        .map(str::to_owned)
        .collect();
    tauri::async_runtime::spawn_blocking(move || {
        let out = Command::new("git")
            .args(&owned_args)
            .current_dir(&root)
            .output()
            .map_err(|_| "Git is not installed or unavailable on PATH.".to_owned())?;
        let stdout = String::from_utf8_lossy(&out.stdout);
        let stderr = String::from_utf8_lossy(&out.stderr);
        let combined = match (stdout.trim().is_empty(), stderr.trim().is_empty()) {
            (false, false) => format!("{}\n{}", stdout.trim(), stderr.trim()),
            (false, true) => stdout.trim().to_owned(),
            (true, false) => stderr.trim().to_owned(),
            (true, true) => "Working tree clean.".to_owned(),
        };
        let branch = Command::new("git")
            .args(["rev-parse", "--abbrev-ref", "HEAD"])
            .current_dir(&root)
            .output()
            .ok()
            .filter(|b| b.status.success())
            .map(|b| String::from_utf8_lossy(&b.stdout).trim().to_owned())
            .filter(|s| !s.is_empty());
        Ok(GitResult {
            ok: out.status.success(),
            branch,
            output: combined,
        })
    })
    .await
    .map_err(super::error)?
}

#[tauri::command]
pub async fn github_search(
    http: State<'_, Client>,
    query: String,
) -> Result<Vec<RepoItem>, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(vec![]);
    }
    let full = if q.to_ascii_lowercase().contains("lua") {
        q.to_owned()
    } else {
        format!("{q} language:Luau")
    };
    let resp = http
        .get("https://api.github.com/search/repositories")
        .query(&[("q", full.as_str()), ("sort", "stars"), ("per_page", "16")])
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|_| "GitHub is unreachable.".to_owned())?;
    if !resp.status().is_success() {
        return Err(format!("GitHub returned {}.", resp.status()));
    }
    let json = resp
        .json::<Value>()
        .await
        .map_err(|_| "Invalid GitHub response.".to_owned())?;
    let items = json["items"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|row| {
            Some(RepoItem {
                full_name: row["full_name"].as_str()?.to_owned(),
                description: row["description"].as_str().unwrap_or("").to_owned(),
                stars: row["stargazers_count"].as_u64().unwrap_or(0),
                language: row["language"].as_str().unwrap_or("Luau").to_owned(),
                default_branch: row["default_branch"].as_str().unwrap_or("main").to_owned(),
                html_url: row["html_url"].as_str().unwrap_or("").to_owned(),
            })
        })
        .collect();
    Ok(items)
}

#[tauri::command]
pub async fn github_files(
    http: State<'_, Client>,
    owner: String,
    repo: String,
    branch: String,
) -> Result<Vec<RepoFile>, String> {
    if !valid_segment(&owner) || !valid_segment(&repo) || !valid_segment(&branch) {
        return Err("Invalid repository path.".into());
    }
    let url = format!("https://api.github.com/repos/{owner}/{repo}/git/trees/{branch}?recursive=1");
    let resp = http
        .get(&url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|_| "GitHub is unreachable.".to_owned())?;
    if !resp.status().is_success() {
        return Err(format!("GitHub returned {}.", resp.status()));
    }
    let json = resp
        .json::<Value>()
        .await
        .map_err(|_| "Invalid GitHub tree response.".to_owned())?;
    let files = json["tree"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|node| node["type"].as_str() == Some("blob"))
        .filter_map(|node| {
            let p = node["path"].as_str()?.to_owned();
            let lower = p.to_ascii_lowercase();
            if !(lower.ends_with(".luau") || lower.ends_with(".lua") || lower.ends_with(".txt")) {
                return None;
            }
            let size = node["size"].as_u64().unwrap_or(0);
            let raw_url = format!("https://raw.githubusercontent.com/{owner}/{repo}/{branch}/{p}");
            Some(RepoFile {
                path: p,
                size,
                raw_url,
            })
        })
        .take(120)
        .collect();
    Ok(files)
}

#[tauri::command]
pub async fn github_raw(http: State<'_, Client>, url: String) -> Result<String, String> {
    if !allowed_raw_url(&url) {
        return Err(
            "Only raw.githubusercontent.com and gist.githubusercontent.com URLs are allowed."
                .into(),
        );
    }
    let resp = http
        .get(&url)
        .send()
        .await
        .map_err(|_| "Could not download file from GitHub.".to_owned())?;
    if !resp.status().is_success() {
        return Err(format!("GitHub returned {}.", resp.status()));
    }
    let bytes = resp
        .bytes()
        .await
        .map_err(|_| "Failed reading file contents.".to_owned())?;
    if bytes.len() > 4 * 1024 * 1024 {
        return Err("Remote script exceeds 4 MiB limit.".into());
    }
    String::from_utf8(bytes.to_vec()).map_err(|_| "File is not valid UTF-8.".to_owned())
}

#[tauri::command]
pub async fn pick_background(app: AppHandle) -> Result<Option<String>, String> {
    let selected = app
        .dialog()
        .file()
        .add_filter(
            "Images and GIFs",
            &["png", "jpg", "jpeg", "webp", "gif", "svg"],
        )
        .blocking_pick_file();
    let Some(file) = selected else {
        return Ok(None);
    };
    let path = file.into_path().map_err(super::error)?;
    let mime = image_mime(&path).ok_or("Choose a PNG, JPG, WebP, GIF, or SVG file.")?;
    let meta = fs::metadata(&path).map_err(super::error)?;
    if meta.len() > 12 * 1024 * 1024 {
        return Err("Choose a background image or GIF under 12 MiB.".into());
    }
    let bytes = fs::read(&path).map_err(super::error)?;
    Ok(Some(format!(
        "data:{mime};base64,{}",
        encode_base64(&bytes)
    )))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base64_encodes_cleanly() {
        assert_eq!(encode_base64(b""), "");
        assert_eq!(encode_base64(b"f"), "Zg==");
        assert_eq!(encode_base64(b"fo"), "Zm8=");
        assert_eq!(encode_base64(b"foo"), "Zm9v");
        assert_eq!(encode_base64(b"Strata!"), "U3RyYXRhIQ==");
    }

    #[test]
    fn guards_raw_urls_and_git_actions() {
        assert!(allowed_raw_url(
            "https://raw.githubusercontent.com/a/b/main/x.luau"
        ));
        assert!(allowed_raw_url(
            "https://gist.githubusercontent.com/a/b/raw/x.lua"
        ));
        assert!(!allowed_raw_url("https://example.com/script.lua"));
        assert!(git_args("status", "").is_ok());
        assert!(git_args("commit", "").is_err());
        assert!(git_args("commit", "feat: update").is_ok());
        assert!(git_args("reset --hard", "").is_err());
        assert_eq!(image_mime(Path::new("snow.GIF")), Some("image/gif"));
        assert_eq!(image_mime(Path::new("bad.exe")), None);
    }
}
