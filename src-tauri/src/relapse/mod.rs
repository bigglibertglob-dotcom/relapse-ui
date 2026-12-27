// SPDX-License-Identifier: GPL-3.0-or-later
// Relapse backend manager & Tauri IPC commands.

pub mod client;
pub mod profiles;
pub mod transport;

use client::{spawn_client_session, ClientCommand, ClientHandle, ClientSnapshot, RelapseLogEvent};
use profiles::{
    create_profile, delete_profile, launch_profile, list_autoexec_files, list_profiles,
    read_global_config, remove_autoexec_file, rename_profile, update_global_config,
    write_autoexec_file, AutoexecFile, ProfileRecord, RelapseConfig, RelapseConfigPatch,
};
use serde::Serialize;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::oneshot;
use tokio::time::timeout;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExecuteTargetResult {
    pub socket_path: String,
    pub profile: String,
    pub ok: bool,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExecuteReport {
    pub succeeded: usize,
    pub failed: usize,
    pub results: Vec<ExecuteTargetResult>,
}

pub struct RelapseManager {
    clients: Mutex<HashMap<PathBuf, ClientHandle>>,
    output_redirect: AtomicBool,
    socket_dir: PathBuf,
}

impl RelapseManager {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            clients: Mutex::new(HashMap::new()),
            output_redirect: AtomicBool::new(true),
            socket_dir: PathBuf::from("/tmp"),
        })
    }

    pub fn snapshots(&self) -> Vec<ClientSnapshot> {
        let guard = self.clients.lock().unwrap();
        let mut out: Vec<ClientSnapshot> = guard
            .values()
            .filter(|h| h.alive.load(Ordering::SeqCst))
            .map(|h| h.snapshot.lock().unwrap().clone())
            .collect();
        out.sort_by(|a, b| a.profile.cmp(&b.profile).then(a.socket_path.cmp(&b.socket_path)));
        out
    }

    pub fn emit_clients(&self, app: &AppHandle) {
        let _ = app.emit("relapse:clients", self.snapshots());
    }

    pub fn scan(self: &Arc<Self>, app: &AppHandle) {
        let found = transport::discover_socket_paths(&self.socket_dir);
        let http = app.state::<reqwest::Client>().inner().clone();
        let redirect = self.output_redirect.load(Ordering::SeqCst);
        let mut changed = false;

        {
            let mut guard = self.clients.lock().unwrap();

            // Remove dead handles or sockets that disappeared and are disconnected
            let to_remove: Vec<PathBuf> = guard
                .iter()
                .filter(|(p, h)| {
                    !h.alive.load(Ordering::SeqCst)
                        || (!found.contains(p) && h.snapshot.lock().unwrap().state == "disconnected")
                })
                .map(|(p, _)| p.clone())
                .collect();

            for path in to_remove {
                if let Some(h) = guard.remove(&path) {
                    let _ = h.tx.try_send(ClientCommand::Shutdown);
                    changed = true;
                }
            }

            // Add newly discovered sockets
            for path in found {
                if guard.contains_key(&path) {
                    continue;
                }
                let mgr = Arc::clone(self);
                let app_change = app.clone();
                let app_log = app.clone();
                let app_clear = app.clone();
                let handle = spawn_client_session(
                    path.clone(),
                    redirect,
                    http.clone(),
                    move || mgr.emit_clients(&app_change),
                    move |ev: RelapseLogEvent| {
                        let _ = app_log.emit("relapse:log", ev);
                    },
                    move |profile: String| {
                        let _ = app_clear.emit("relapse:console_clear", profile);
                    },
                );
                guard.insert(path, handle);
                changed = true;
            }
        }

        if changed {
            self.emit_clients(app);
        }
    }

    pub fn start_discovery(self: &Arc<Self>, app: AppHandle) {
        let mgr = Arc::clone(self);
        tauri::async_runtime::spawn(async move {
            loop {
                mgr.scan(&app);
                tokio::time::sleep(Duration::from_millis(1200)).await;
            }
        });
    }

    pub fn is_profile_running(&self, profile: &str) -> bool {
        let guard = self.clients.lock().unwrap();
        guard.values().any(|h| {
            h.alive.load(Ordering::SeqCst) && {
                let s = h.snapshot.lock().unwrap();
                s.profile == profile && s.state != "disconnected"
            }
        })
    }

    pub fn set_output_redirect(&self, enabled: bool) {
        self.output_redirect.store(enabled, Ordering::SeqCst);
        let senders: Vec<_> = {
            let guard = self.clients.lock().unwrap();
            guard
                .values()
                .filter(|h| h.alive.load(Ordering::SeqCst))
                .map(|h| h.tx.clone())
                .collect()
        };
        for tx in senders {
            let _ = tx.try_send(ClientCommand::SetOutputRedirect(enabled));
        }
    }

    pub fn output_redirect(&self) -> bool {
        self.output_redirect.load(Ordering::SeqCst)
    }

    pub async fn execute(
        &self,
        source: String,
        name: String,
        targets: Option<Vec<String>>,
    ) -> Result<ExecuteReport, String> {
        let use_redirect = self.output_redirect.load(Ordering::SeqCst);
        let selected: Vec<(String, String, tokio::sync::mpsc::Sender<ClientCommand>)> = {
            let guard = self.clients.lock().unwrap();
            guard
                .values()
                .filter(|h| h.alive.load(Ordering::SeqCst))
                .filter_map(|h| {
                    let s = h.snapshot.lock().unwrap();
                    let matches_target = match &targets {
                        Some(list) if !list.is_empty() => {
                            list.iter().any(|t| t == &s.socket_path || t == &s.profile)
                        }
                        _ => s.ready,
                    };
                    if matches_target {
                        Some((s.socket_path.clone(), s.profile.clone(), h.tx.clone()))
                    } else {
                        None
                    }
                })
                .collect()
        };

        if selected.is_empty() {
            return Err(
                "No ready Relapse client connected. Launch a profile from Clients or start Relapse."
                    .into(),
            );
        }

        let mut results = Vec::with_capacity(selected.len());
        let mut succeeded = 0usize;
        let mut failed = 0usize;

        for (socket_path, profile, tx) in selected {
            let (reply_tx, reply_rx) = oneshot::channel();
            let send_res = tx
                .send(ClientCommand::Execute {
                    name: name.clone(),
                    source: source.clone(),
                    use_redirect,
                    reply: reply_tx,
                })
                .await;
            let outcome = match send_res {
                Err(_) => Err("Client session closed.".into()),
                Ok(()) => match timeout(Duration::from_secs(10), reply_rx).await {
                    Ok(Ok(res)) => res,
                    Ok(Err(_)) => Err("Client closed before acknowledgement.".into()),
                    Err(_) => Err("Execution timed out waiting for acknowledgement.".into()),
                },
            };
            match outcome {
                Ok(()) => {
                    succeeded += 1;
                    results.push(ExecuteTargetResult {
                        socket_path,
                        profile,
                        ok: true,
                        detail: "Submitted".into(),
                    });
                }
                Err(detail) => {
                    failed += 1;
                    results.push(ExecuteTargetResult {
                        socket_path,
                        profile,
                        ok: false,
                        detail,
                    });
                }
            }
        }

        Ok(ExecuteReport {
            succeeded,
            failed,
            results,
        })
    }
}

#[tauri::command]
pub fn relapse_clients(mgr: State<'_, Arc<RelapseManager>>) -> Vec<ClientSnapshot> {
    mgr.snapshots()
}

#[tauri::command]
pub fn relapse_refresh(
    app: AppHandle,
    mgr: State<'_, Arc<RelapseManager>>,
) -> Vec<ClientSnapshot> {
    mgr.inner().scan(&app);
    mgr.snapshots()
}

#[tauri::command]
pub async fn relapse_execute(
    mgr: State<'_, Arc<RelapseManager>>,
    source: String,
    name: String,
    targets: Option<Vec<String>>,
) -> Result<ExecuteReport, String> {
    mgr.execute(source, name, targets).await
}

#[tauri::command]
pub fn relapse_set_output_redirect(
    mgr: State<'_, Arc<RelapseManager>>,
    enabled: bool,
) -> bool {
    mgr.set_output_redirect(enabled);
    mgr.output_redirect()
}

#[tauri::command]
pub fn relapse_get_output_redirect(mgr: State<'_, Arc<RelapseManager>>) -> bool {
    mgr.output_redirect()
}

#[tauri::command]
pub fn relapse_config_get(launcher_override: Option<String>) -> Result<RelapseConfig, String> {
    read_global_config(launcher_override.as_deref())
}

#[tauri::command]
pub fn relapse_config_set(
    patch: RelapseConfigPatch,
    launcher_override: Option<String>,
) -> Result<RelapseConfig, String> {
    update_global_config(patch, launcher_override.as_deref())
}

#[tauri::command]
pub fn relapse_profiles_list() -> Result<Vec<ProfileRecord>, String> {
    list_profiles()
}

#[tauri::command]
pub fn relapse_profile_create(name: String) -> Result<ProfileRecord, String> {
    create_profile(&name)
}

#[tauri::command]
pub fn relapse_profile_rename(
    mgr: State<'_, Arc<RelapseManager>>,
    name: String,
    next: String,
) -> Result<(), String> {
    if mgr.is_profile_running(&name) {
        return Err(format!("Stop profile '{name}' before renaming it."));
    }
    rename_profile(&name, &next)
}

#[tauri::command]
pub fn relapse_profile_delete(
    mgr: State<'_, Arc<RelapseManager>>,
    name: String,
) -> Result<(), String> {
    if mgr.is_profile_running(&name) {
        return Err(format!("Stop profile '{name}' before deleting it."));
    }
    delete_profile(&name)
}

#[tauri::command]
pub fn relapse_launch(
    profile: String,
    place_id: Option<String>,
    job_id: Option<String>,
    launcher_override: Option<String>,
) -> Result<u32, String> {
    launch_profile(
        &profile,
        launcher_override.as_deref(),
        place_id.as_deref(),
        job_id.as_deref(),
    )
}

#[tauri::command]
pub fn relapse_autoexec_list() -> Result<Vec<AutoexecFile>, String> {
    list_autoexec_files()
}

#[tauri::command]
pub fn relapse_autoexec_write(name: String, content: String) -> Result<String, String> {
    write_autoexec_file(&name, &content)
}

#[tauri::command]
pub fn relapse_autoexec_remove(name: String) -> Result<(), String> {
    remove_autoexec_file(&name)
}

/// Grants the workspace file API access to Relapse's workspace or autoexec folder
/// so the user can open either directory directly in the Relapse UI Explorer.
#[tauri::command]
pub fn relapse_grant_dir(app: AppHandle, kind: String) -> Result<String, String> {
    let cfg = read_global_config(None)?;
    let target = match kind.as_str() {
        "workspace" => PathBuf::from(&cfg.workspace),
        "autoexec" => PathBuf::from(&cfg.autoexec),
        _ => return Err("Choose 'workspace' or 'autoexec'.".into()),
    };
    if !target.exists() {
        std::fs::create_dir_all(&target).map_err(|e| format!("Could not create folder: {e}"))?;
    }
    let canonical = target
        .canonicalize()
        .map_err(|e| format!("Could not resolve folder: {e}"))?;
    super::grant_path(&app, &canonical)?;
    Ok(canonical.to_string_lossy().into_owned())
}
