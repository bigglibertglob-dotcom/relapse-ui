// Keep ownership of the launchers started by this app. Never signal a PID
// supplied by a client, a file, or the webview.
use std::{process::Child, sync::Mutex};

static LAUNCHERS: Mutex<Vec<(String, Child)>> = Mutex::new(Vec::new());

pub fn track(profile: &str, child: Child) -> Result<u32, String> {
    let id = child.id();
    let mut entries = LAUNCHERS.lock().map_err(|e| e.to_string())?;
    entries.retain_mut(|(_, proc)| !matches!(proc.try_wait(), Ok(Some(_))));
    entries.push((profile.to_owned(), child));
    Ok(id)
}

#[tauri::command]
pub fn running_launchers() -> Result<Vec<String>, String> {
    let mut entries = LAUNCHERS.lock().map_err(|e| e.to_string())?;
    entries.retain_mut(|(_, proc)| !matches!(proc.try_wait(), Ok(Some(_))));
    Ok(entries.iter().map(|(name, _)| name.clone()).collect())
}

#[tauri::command]
pub fn stop_launchers(profiles: Vec<String>) -> Result<usize, String> {
    let mut entries = LAUNCHERS.lock().map_err(|e| e.to_string())?;
    let mut count = 0;
    for (name, child) in entries.iter_mut() {
        if !profiles.contains(name) || child.try_wait().map_err(|e| e.to_string())?.is_some() {
            continue;
        }
        // We hold the only Child handle, so the PID can't be recycled until
        // this process is reaped. Request a graceful shutdown on Linux.
        #[cfg(target_os = "linux")]
        if unsafe { libc::kill(child.id() as libc::pid_t, libc::SIGTERM) } != 0 {
            return Err(std::io::Error::last_os_error().to_string());
        }
        #[cfg(not(target_os = "linux"))]
        child.kill().map_err(|e| e.to_string())?;
        count += 1;
    }
    Ok(count)
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::*;
    #[test]
    fn only_stops_owned_matching_launchers() {
        let child = std::process::Command::new("sleep")
            .arg("10")
            .spawn()
            .unwrap();
        track("Test", child).unwrap();
        assert_eq!(stop_launchers(vec!["Other".into()]).unwrap(), 0);
        assert_eq!(running_launchers().unwrap(), vec!["Test"]);
        assert_eq!(stop_launchers(vec!["Test".into()]).unwrap(), 1);
        for _ in 0..100 {
            if running_launchers().unwrap().is_empty() {
                return;
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        panic!("launcher did not exit");
    }
}
