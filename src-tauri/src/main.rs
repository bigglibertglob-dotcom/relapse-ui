#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#[cfg(target_os = "linux")]
mod frost;
mod plugins;
mod relapse;
mod launchers;
mod roblox;
mod scripts;
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;
type Result<T> = std::result::Result<T, String>;
type Grants = Mutex<Vec<PathBuf>>;
fn error(e: impl ToString) -> String {
    e.to_string()
}
fn script(p: &Path) -> bool {
    matches!(
        p.extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_lowercase()
            .as_str(),
        "lua" | "luau" | "txt"
    )
}
fn checked(app: &AppHandle, path: &Path) -> Result<PathBuf> {
    let p = if path.exists() {
        path.canonicalize().map_err(error)?
    } else {
        if path.is_symlink() {
            return Err("Invalid link".into());
        }
        path.parent()
            .ok_or("Missing parent")?
            .canonicalize()
            .map_err(error)?
            .join(path.file_name().ok_or("Missing name")?)
    };
    if app
        .state::<Grants>()
        .lock()
        .unwrap()
        .iter()
        .any(|g| p == *g || (g.is_dir() && p.starts_with(g)))
    {
        Ok(p)
    } else {
        Err("Reopen this file or folder to grant access".into())
    }
}
pub(crate) fn grant_path(app: &AppHandle, p: &Path) -> Result<()> {
    let state = app.state::<Grants>();
    let mut paths = state.lock().unwrap();
    let owned = p.to_path_buf();
    if !paths.contains(&owned) {
        paths.push(owned);
        fs::write(
            app.path()
                .app_data_dir()
                .map_err(error)?
                .join("access.json"),
            serde_json::to_vec(&*paths).map_err(error)?,
        )
        .map_err(error)?;
    }
    Ok(())
}

#[tauri::command]
async fn choose(
    app: AppHandle,
    kind: String,
    dir: Option<PathBuf>,
    name: String,
) -> Result<Option<PathBuf>> {
    let mut picker = app.dialog().file();
    if let Some(d) = dir {
        picker = picker.set_directory(d)
    }
    let selected = if kind == "folder" {
        picker.blocking_pick_folder()
    } else if kind == "exportLog" {
        picker
            .add_filter("Text log", &["txt"])
            .set_file_name(name)
            .blocking_save_file()
    } else {
        let f = picker.add_filter("Lua, Luau and text", &["lua", "luau", "txt"]);
        if kind == "save" {
            f.set_file_name(name).blocking_save_file()
        } else {
            f.blocking_pick_file()
        }
    };
    let Some(file) = selected else {
        return Ok(None);
    };
    let mut p = file.into_path().map_err(error)?;
    if matches!(kind.as_str(), "save" | "exportLog") && p.extension().is_none() {
        p.set_extension(if kind == "exportLog" { "txt" } else { "luau" });
        if p.exists() {
            return Err("File already exists. Choose its full name to confirm replacement.".into());
        }
    }
    if kind != "folder" && !script(&p) {
        return Err("Choose a .lua, .luau or .txt file".into());
    }
    let p = if p.exists() {
        p.canonicalize().map_err(error)?
    } else {
        p.parent()
            .ok_or("Missing folder")?
            .canonicalize()
            .map_err(error)?
            .join(p.file_name().ok_or("Missing name")?)
    };
    if kind == "exportLog"
        && !p
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("txt"))
    {
        return Err("Choose a .txt file for the console export.".into());
    }
    grant_path(&app, &p)?;
    Ok(Some(p))
}
#[tauri::command]
async fn read(app: AppHandle, path: PathBuf) -> Result<String> {
    let p = checked(&app, &path)?;
    if !script(&p) || p.metadata().map_err(error)?.len() > 16 * 1024 * 1024 {
        return Err("Choose a UTF-8 script under 16 MiB".into());
    }
    fs::read_to_string(p).map_err(error)
}
#[tauri::command]
async fn write(
    app: AppHandle,
    path: PathBuf,
    text: String,
    previous: Option<String>,
) -> Result<()> {
    let p = checked(&app, &path)?;
    save_checked(p, text, previous)
}
fn save_checked(p: PathBuf, text: String, previous: Option<String>) -> Result<()> {
    if !script(&p) {
        return Err("Use .lua, .luau or .txt".into());
    }
    if let Some(old) = previous {
        if fs::read_to_string(&p).map_err(error)? != old {
            return Err("File changed on disk. Use Save As to keep your changes.".into());
        }
    }
    let mut tmp =
        tempfile::NamedTempFile::new_in(p.parent().ok_or("Missing parent")?).map_err(error)?;
    if let Ok(meta) = p.metadata() {
        if meta.permissions().readonly() {
            return Err("Read-only file".into());
        }
        tmp.as_file()
            .set_permissions(meta.permissions())
            .map_err(error)?;
    }
    tmp.write_all(text.as_bytes()).map_err(error)?;
    tmp.as_file().sync_all().map_err(error)?;
    tmp.persist(p).map_err(error)?;
    Ok(())
}
#[tauri::command]
async fn list(app: AppHandle, path: PathBuf) -> Result<Vec<(PathBuf, bool)>> {
    let mut out = vec![];
    for entry in fs::read_dir(checked(&app, &path)?).map_err(error)? {
        let entry = entry.map_err(error)?;
        let p = entry.path();
        let ty = entry.file_type().map_err(error)?;
        if ty.is_dir() || (ty.is_file() && script(&p)) {
            out.push((p, ty.is_dir()))
        }
    }
    Ok(out)
}
#[tauri::command]
async fn create(app: AppHandle, path: PathBuf, folder: bool) -> Result<()> {
    let p = checked(&app, &path)?;
    if folder {
        fs::create_dir(p).map_err(error)
    } else if script(&p) {
        fs::File::create_new(p).map(|_| ()).map_err(error)
    } else {
        Err("Invalid extension".into())
    }
}
#[tauri::command]
async fn launch(web: bool) -> Result<()> {
    if web {
        return open::that("https://www.roblox.com/discover").map_err(error);
    }
    if cfg!(target_os = "linux") {
        let cfg = relapse::profiles::read_global_config(None)?;
        relapse::profiles::launch_profile(&cfg.default_profile, None, None, None)?;
        return Ok(());
    }
    open::that("roblox:").map_err(|_| {
        "No Roblox handler found. Install Roblox or choose Browser in Behavior settings.".into()
    })
}
#[tauri::command]
async fn lint(text: String) -> Result<Vec<(usize, usize, String)>> {
    tauri::async_runtime::spawn_blocking(move || syntax(&text))
        .await
        .map_err(error)
}
fn syntax(text: &str) -> Vec<(usize, usize, String)> {
    full_moon::parse(text)
        .err()
        .unwrap_or_default()
        .into_iter()
        .take(100)
        .map(|e| {
            let start = e.range().0;
            (
                start.line(),
                start.character(),
                e.error_message().into_owned(),
            )
        })
        .collect()
}
#[tauri::command]
fn copy_script(app: AppHandle, text: String) -> Result<()> {
    use tauri_plugin_clipboard_manager::ClipboardExt;
    app.clipboard().write_text(text).map_err(error)
}

fn rename_checked(path: &Path, next: &Path, previous: &str) -> Result<()> {
    if !script(path)
        || !script(next)
        || path.parent() != next.parent()
        || !path.is_file()
        || path.is_symlink()
    {
        return Err("Choose a script name in the same folder.".into());
    }
    if fs::read_to_string(path).map_err(error)? != previous {
        return Err("Script changed on disk. Reopen before renaming.".into());
    }
    // Creating a link fails atomically if another file already occupies the name.
    fs::hard_link(path, next).map_err(|e| {
        if e.kind() == std::io::ErrorKind::AlreadyExists {
            "That name is already taken.".into()
        } else {
            error(e)
        }
    })?;
    if let Err(e) = fs::remove_file(path) {
        let _ = fs::remove_file(next);
        return Err(error(e));
    }
    Ok(())
}
#[tauri::command]
async fn rename_script(
    app: AppHandle,
    path: PathBuf,
    next: PathBuf,
    previous: String,
) -> Result<()> {
    let old = checked(&app, &path)?;
    if old != path || next.file_name().is_none() {
        return Err("Reopen the original script before renaming.".into());
    }
    let access = app
        .path()
        .app_data_dir()
        .map_err(error)?
        .join("access.json");
    let state = app.state::<Grants>();
    let mut grants = state.lock().unwrap();
    rename_checked(&old, &next, &previous)?;
    if grants.contains(&old) {
        let updated: Vec<_> = grants
            .iter()
            .map(|p| if *p == old { next.clone() } else { p.clone() })
            .collect();
        if let Err(e) = fs::write(access, serde_json::to_vec(&updated).map_err(error)?) {
            let _ = rename_checked(&next, &old, &previous);
            return Err(error(e));
        }
        *grants = updated;
    }
    Ok(())
}
/// Blurs the windows behind this one. False when the desktop can't.
#[tauri::command]
fn frost(window: tauri::WebviewWindow, on: bool) -> Result<bool> {
    #[cfg(target_os = "linux")]
    return frost::set(&window.gtk_window().map_err(error)?, on);
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (window, on);
        Ok(false)
    }
}
fn main() {
    // Desktops find the icon by this name, which is otherwise the file's name
    #[cfg(target_os = "linux")]
    gtk::glib::set_prgname(Some("relapse"));
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            app.manage(roblox::http()?);
            app.manage(Mutex::new(roblox::Reader::default()));
            let dir = app.path().app_data_dir()?;
            fs::create_dir_all(&dir)?;
            let paths: Vec<PathBuf> = fs::read(dir.join("access.json"))
                .ok()
                .and_then(|v| serde_json::from_slice(&v).ok())
                .unwrap_or_default();
            app.manage(Mutex::new(paths));
            let manager = relapse::RelapseManager::new();
            app.manage(std::sync::Arc::clone(&manager));
            manager.start_discovery(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            relapse::relapse_clients,
            relapse::relapse_refresh,
            relapse::relapse_execute,
            relapse::relapse_set_output_redirect,
            relapse::relapse_get_output_redirect,
            relapse::relapse_config_get,
            relapse::relapse_config_set,
            relapse::relapse_profiles_list,
            relapse::relapse_profile_create,
            relapse::relapse_profile_rename,
            relapse::relapse_profile_delete,
            relapse::relapse_launch,
            launchers::running_launchers,
            launchers::stop_launchers,
            relapse::relapse_autoexec_list,
            relapse::relapse_autoexec_write,
            relapse::relapse_autoexec_remove,
            relapse::relapse_grant_dir,
            roblox::local_session,
            roblox::player_avatar,
            roblox::player_name,
            roblox::experience,
            plugins::git_action,
            plugins::github_search,
            plugins::github_files,
            plugins::github_raw,
            plugins::pick_background,
            scripts::script_list,
            scripts::script_text,
            frost,
            choose,
            read,
            write,
            list,
            create,
            launch,
            lint,
            rename_script,
            copy_script
        ])
        .run(tauri::generate_context!())
        .expect("Relapse failed to start");
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn luau() {
        assert!(syntax("local x: number = 1\nx += 2").is_empty());
        assert_eq!(syntax("print(1)\nlocal = 3")[0].0, 2);
    }
    #[test]
    fn save_and_external_edit() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("play.luau");
        save_checked(p.clone(), "original".into(), None).unwrap();
        save_checked(p.clone(), "updated".into(), Some("original".into())).unwrap();
        assert!(save_checked(p.clone(), "stale".into(), Some("original".into())).is_err());
        assert_eq!(fs::read_to_string(p).unwrap(), "updated");
    }
    #[test]
    fn rename_guards() {
        let tmp = tempfile::tempdir().unwrap();
        let a = tmp.path().join("a.lua");
        let b = tmp.path().join("b.luau");
        fs::write(&a, "a").unwrap();
        assert!(rename_checked(&a, &b, "stale").is_err());
        assert!(rename_checked(&a, &tmp.path().join("../outside.lua"), "a").is_err());
        rename_checked(&a, &b, "a").unwrap();
        assert!(!a.exists());
        assert_eq!(fs::read_to_string(&b).unwrap(), "a");
        fs::write(&a, "other").unwrap();
        assert!(rename_checked(&b, &a, "a").is_err());
        assert_eq!(fs::read_to_string(a).unwrap(), "other");
    }
    #[test]
    fn extensions() {
        assert!(script(Path::new("Test.LUA")));
        assert!(!script(Path::new("a.lua.exe")))
    }
}
