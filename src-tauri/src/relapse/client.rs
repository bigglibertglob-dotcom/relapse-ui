// SPDX-License-Identifier: GPL-3.0-or-later
// Relapse client session managing @main, relapsegtk.session.v2 (output redirection),
// and relapsegtk.console.v3 (live place/job info & rconsole output).

use serde::Serialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::time::Duration;
use tokio::sync::{mpsc, oneshot};
use tokio::time::{sleep, timeout};

use super::profiles::{is_valid_name, read_account_cache, resolve_profile_data_dir};

#[cfg(unix)]
use super::transport::{connect_channel, OPENING_TIMEOUT_MS};

const SESSION_SCRIPT: &str = include_str!("scripts/session.luau");
const CONSOLE_SCRIPT: &str = include_str!("scripts/console.luau");

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientSnapshot {
    pub socket_path: String,
    pub profile: String,
    pub pid: Option<u32>,
    pub state: String, // "connecting" | "waiting" | "ready" | "disconnected"
    pub ready: bool,
    pub session: i64,
    pub output_ready: bool,
    pub output_state: String, // "off" | "waiting" | "connecting" | "ready" | "failed"
    pub place_id: Option<u64>,
    pub universe_id: Option<u64>,
    pub job_id: Option<String>,
    pub place_name: Option<String>,
    pub username: Option<String>,
    pub display_name: Option<String>,
    pub user_id: Option<u64>,
    pub avatar: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RelapseLogEvent {
    pub socket_path: String,
    pub profile: String,
    pub level: String, // "Info" | "Warning" | "Error" | "Success"
    pub text: String,
}

pub enum ClientCommand {
    Execute {
        name: String,
        source: String,
        use_redirect: bool,
        reply: oneshot::Sender<Result<(), String>>,
    },
    SetOutputRedirect(bool),
    Shutdown,
}

pub struct ClientHandle {
    pub snapshot: Arc<Mutex<ClientSnapshot>>,
    pub tx: mpsc::Sender<ClientCommand>,
    pub alive: Arc<AtomicBool>,
}

pub fn infer_profile_from_socket(socket_path: &std::path::Path) -> Option<String> {
    let fname = socket_path.file_name()?.to_str()?;
    let rest = fname.strip_prefix("relapse-")?.strip_suffix(".sock")?;
    if is_valid_name(rest) {
        Some(rest.to_string())
    } else {
        None
    }
}

/// UTF-8 safe Lua string literal escaping matching relapsegtk/src/socket/bridge.c.
pub fn lua_quote(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 2);
    out.push('"');
    for ch in text.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            c if (c as u32) < 32 || (c as u32) == 127 => {
                out.push_str(&format!("\\{:03}", c as u32));
            }
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn map_level(raw: &str) -> &'static str {
    match raw.to_ascii_lowercase().as_str() {
        "warn" | "warning" => "Warning",
        "error" | "err" => "Error",
        "success" | "ok" => "Success",
        _ => "Info",
    }
}

fn clamp_script_name(name: &str) -> &str {
    if !name.is_empty() && name.len() <= 255 {
        name
    } else {
        "editor.luau"
    }
}

pub fn make_initial_snapshot(socket_path: &std::path::Path) -> ClientSnapshot {
    let profile = infer_profile_from_socket(socket_path).unwrap_or_else(|| "Default".into());
    let account = resolve_profile_data_dir(&profile)
        .ok()
        .and_then(|d| read_account_cache(&d));
    ClientSnapshot {
        socket_path: socket_path.to_string_lossy().into_owned(),
        profile,
        pid: None,
        state: "connecting".into(),
        ready: false,
        session: 0,
        output_ready: false,
        output_state: "waiting".into(),
        place_id: None,
        universe_id: None,
        job_id: None,
        place_name: None,
        username: account.as_ref().map(|a| a.username.clone()),
        display_name: account.as_ref().map(|a| a.display_name.clone()),
        user_id: account.as_ref().map(|a| a.user_id),
        avatar: account.and_then(|a| a.avatar_data_url),
    }
}

#[cfg(unix)]
pub fn spawn_client_session<FNotify, FLog, FClear>(
    socket_path: PathBuf,
    output_redirect: bool,
    http: reqwest::Client,
    on_change: FNotify,
    on_log: FLog,
    on_clear: FClear,
) -> ClientHandle
where
    FNotify: Fn() + Send + Sync + 'static,
    FLog: Fn(RelapseLogEvent) + Send + Sync + 'static,
    FClear: Fn(String) + Send + Sync + 'static,
{
    let snapshot = Arc::new(Mutex::new(make_initial_snapshot(&socket_path)));
    let alive = Arc::new(AtomicBool::new(true));
    let (tx, rx) = mpsc::channel::<ClientCommand>(64);

    let snap_bg = Arc::clone(&snapshot);
    let alive_bg = Arc::clone(&alive);
    let on_change = Arc::new(on_change);
    let on_log = Arc::new(on_log);
    let on_clear = Arc::new(on_clear);

    tauri::async_runtime::spawn(async move {
        run_client_loop(
            socket_path,
            output_redirect,
            http,
            snap_bg,
            alive_bg,
            rx,
            on_change,
            on_log,
            on_clear,
        )
        .await;
    });

    ClientHandle {
        snapshot,
        tx,
        alive,
    }
}

#[cfg(not(unix))]
pub fn spawn_client_session<FNotify, FLog, FClear>(
    socket_path: PathBuf,
    _output_redirect: bool,
    _http: reqwest::Client,
    _on_change: FNotify,
    _on_log: FLog,
    _on_clear: FClear,
) -> ClientHandle
where
    FNotify: Fn() + Send + Sync + 'static,
    FLog: Fn(RelapseLogEvent) + Send + Sync + 'static,
    FClear: Fn(String) + Send + Sync + 'static,
{
    let snapshot = Arc::new(Mutex::new(make_initial_snapshot(&socket_path)));
    let alive = Arc::new(AtomicBool::new(false));
    let (tx, _rx) = mpsc::channel::<ClientCommand>(1);
    ClientHandle {
        snapshot,
        tx,
        alive,
    }
}

#[cfg(unix)]
async fn lookup_universe_id(http: &reqwest::Client, place_id: u64) -> Option<u64> {
    let url = format!("https://apis.roblox.com/universes/v1/places/{place_id}/universe");
    let resp = http.get(url).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let val: Value = resp.json().await.ok()?;
    val.get("universeId").and_then(Value::as_u64).filter(|&u| u > 0)
}

#[cfg(unix)]
#[allow(clippy::too_many_arguments)]
async fn run_client_loop<FNotify, FLog, FClear>(
    socket_path: PathBuf,
    initial_redirect: bool,
    http: reqwest::Client,
    snapshot: Arc<Mutex<ClientSnapshot>>,
    alive: Arc<AtomicBool>,
    mut rx: mpsc::Receiver<ClientCommand>,
    on_change: Arc<FNotify>,
    on_log: Arc<FLog>,
    on_clear: Arc<FClear>,
) where
    FNotify: Fn() + Send + Sync + 'static,
    FLog: Fn(RelapseLogEvent) + Send + Sync + 'static,
    FClear: Fn(String) + Send + Sync + 'static,
{
    let mut redirect_enabled = initial_redirect;
    let mut consecutive_failures: u32 = 0;

    loop {
        if !socket_path.exists() {
            break;
        }

        let opened = match connect_channel(&socket_path, "@main", OPENING_TIMEOUT_MS).await {
            Ok(ch) => {
                consecutive_failures = 0;
                ch
            }
            Err(_) => {
                consecutive_failures += 1;
                {
                    let mut s = snapshot.lock().unwrap();
                    s.state = "disconnected".into();
                    s.ready = false;
                    s.session = 0;
                    s.output_ready = false;
                    s.output_state = if redirect_enabled { "waiting" } else { "off" }.into();
                }
                on_change();
                if consecutive_failures >= 3 && !socket_path.exists() {
                    break;
                }
                // Wait 1.5s or handle shutdown / commands
                tokio::select! {
                    _ = sleep(Duration::from_millis(1500)) => continue,
                    cmd = rx.recv() => match cmd {
                        Some(ClientCommand::Shutdown) | None => break,
                        Some(ClientCommand::SetOutputRedirect(v)) => {
                            redirect_enabled = v;
                            continue;
                        }
                        Some(ClientCommand::Execute { reply, .. }) => {
                            let _ = reply.send(Err("Relapse client is not connected.".into()));
                            continue;
                        }
                    }
                }
            }
        };

        let mut reader = opened.reader;
        let mut writer = opened.writer;
        let peer_pid = opened.peer_pid;

        // First message on @main MUST be "hello"
        let hello = match timeout(Duration::from_secs(5), reader.read_json()).await {
            Ok(Ok(val)) => val,
            _ => {
                sleep(Duration::from_millis(500)).await;
                continue;
            }
        };

        if hello.get("type").and_then(Value::as_str) != Some("hello") {
            sleep(Duration::from_millis(1000)).await;
            continue;
        }

        // Prefer SO_PEERCRED host PID over container/namespace hello.pid
        let resolved_pid = peer_pid.or_else(|| {
            hello
                .get("pid")
                .and_then(Value::as_u64)
                .and_then(|v| u32::try_from(v).ok())
        });
        let hello_profile = hello
            .get("profile")
            .and_then(Value::as_str)
            .filter(|s| is_valid_name(s))
            .map(str::to_string);
        let mut ready = hello.get("ready").and_then(Value::as_bool).unwrap_or(false);
        let mut session = hello.get("session").and_then(Value::as_i64).unwrap_or(0);

        let profile_name = infer_profile_from_socket(&socket_path)
            .or(hello_profile)
            .unwrap_or_else(|| "Default".into());

        // Refresh cached account info
        let account = resolve_profile_data_dir(&profile_name)
            .ok()
            .and_then(|d| read_account_cache(&d));

        {
            let mut s = snapshot.lock().unwrap();
            s.profile = profile_name.clone();
            s.pid = resolved_pid;
            s.ready = ready;
            s.session = session;
            s.state = if ready { "ready" } else { "waiting" }.into();
            s.output_ready = false;
            s.output_state = if !redirect_enabled {
                "off"
            } else if ready {
                "connecting"
            } else {
                "waiting"
            }
            .into();
            if let Some(acc) = account {
                s.username = Some(acc.username);
                s.display_name = Some(acc.display_name);
                s.user_id = Some(acc.user_id);
                s.avatar = acc.avatar_data_url;
            }
        }
        on_change();

        let mut next_script_id: i64 = 1;
        let mut pending: HashMap<i64, oneshot::Sender<Result<(), String>>> = HashMap::new();
        let mut output_bridge_task: Option<tauri::async_runtime::JoinHandle<()>> = None;
        let mut console_bridge_task: Option<tauri::async_runtime::JoinHandle<()>> = None;
        let mut bridged_session: i64 = 0;

        // Helper to sync secondary channels whenever session/redirect changes
        async fn start_bridges<FN, FL, FC>(
            socket_path: &std::path::Path,
            profile_name: &str,
            ready: bool,
            session: i64,
            redirect_enabled: bool,
            next_script_id: &mut i64,
            writer: &mut super::transport::ChannelWriter,
            snapshot: &Arc<Mutex<ClientSnapshot>>,
            http: &reqwest::Client,
            on_change: &Arc<FN>,
            on_log: &Arc<FL>,
            on_clear: &Arc<FC>,
            output_task: &mut Option<tauri::async_runtime::JoinHandle<()>>,
            console_task: &mut Option<tauri::async_runtime::JoinHandle<()>>,
        ) where
            FN: Fn() + Send + Sync + 'static,
            FL: Fn(RelapseLogEvent) + Send + Sync + 'static,
            FC: Fn(String) + Send + Sync + 'static,
        {
            if let Some(t) = output_task.take() {
                t.abort();
            }
            if let Some(t) = console_task.take() {
                t.abort();
            }
            {
                let mut s = snapshot.lock().unwrap();
                s.output_ready = false;
                if !ready || session <= 0 {
                    s.output_state = if redirect_enabled { "waiting" } else { "off" }.into();
                    s.place_id = None;
                    s.universe_id = None;
                    s.job_id = None;
                    s.place_name = None;
                } else {
                    s.output_state = if redirect_enabled { "connecting" } else { "off" }.into();
                }
            }
            on_change();

            if !ready || session <= 0 {
                return;
            }

            // 1. Always start console.luau bridge for live placeId/jobId/name & rconsole*
            let console_id = *next_script_id;
            *next_script_id += 1;
            let _ = writer
                .send_json(&json!({
                    "op": "execute",
                    "script_id": console_id,
                    "session": session,
                    "name": "relapsegtk-console.luau",
                    "source": CONSOLE_SCRIPT
                }))
                .await;

            let sp = socket_path.to_path_buf();
            let prof = profile_name.to_string();
            let snap = Arc::clone(snapshot);
            let http_c = http.clone();
            let oc = Arc::clone(on_change);
            let ol = Arc::clone(on_log);
            let ocl = Arc::clone(on_clear);
            *console_task = Some(tauri::async_runtime::spawn(async move {
                run_console_bridge(sp, prof, snap, http_c, oc, ol, ocl).await;
            }));

            // 2. Start session.luau output redirection bridge if enabled
            if redirect_enabled {
                let session_id = *next_script_id;
                *next_script_id += 1;
                let _ = writer
                    .send_json(&json!({
                        "op": "execute",
                        "script_id": session_id,
                        "session": session,
                        "name": "relapsegtk-session.luau",
                        "source": SESSION_SCRIPT
                    }))
                    .await;

                let sp = socket_path.to_path_buf();
                let prof = profile_name.to_string();
                let snap = Arc::clone(snapshot);
                let oc = Arc::clone(on_change);
                let ol = Arc::clone(on_log);
                *output_task = Some(tauri::async_runtime::spawn(async move {
                    run_output_bridge(sp, prof, snap, oc, ol).await;
                }));
            }
        }

        if ready && session > 0 {
            bridged_session = session;
            start_bridges(
                &socket_path,
                &profile_name,
                ready,
                session,
                redirect_enabled,
                &mut next_script_id,
                &mut writer,
                &snapshot,
                &http,
                &on_change,
                &on_log,
                &on_clear,
                &mut output_bridge_task,
                &mut console_bridge_task,
            )
            .await;
        }

        let mut shutdown = false;

        loop {
            tokio::select! {
                msg = reader.read_json() => {
                    let Ok(val) = msg else {
                        break;
                    };
                    let msg_type = val.get("type").and_then(Value::as_str).unwrap_or("");
                    match msg_type {
                        "status" => {
                            let next_ready = val.get("ready").and_then(Value::as_bool).unwrap_or(false);
                            let next_session = val.get("session").and_then(Value::as_i64).unwrap_or(0);
                            if !next_ready || next_session != session {
                                for (_, tx_reply) in pending.drain() {
                                    let _ = tx_reply.send(Err("Executor session changed before acknowledgement.".into()));
                                }
                            }
                            ready = next_ready;
                            session = next_session;
                            {
                                let mut s = snapshot.lock().unwrap();
                                s.ready = ready;
                                s.session = session;
                                s.state = if ready { "ready" } else { "waiting" }.into();
                            }
                            on_change();
                            if (ready && session > 0 && session != bridged_session) || (!ready && bridged_session != 0) {
                                bridged_session = if ready { session } else { 0 };
                                start_bridges(
                                    &socket_path,
                                    &profile_name,
                                    ready,
                                    session,
                                    redirect_enabled,
                                    &mut next_script_id,
                                    &mut writer,
                                    &snapshot,
                                    &http,
                                    &on_change,
                                    &on_log,
                                    &on_clear,
                                    &mut output_bridge_task,
                                    &mut console_bridge_task,
                                ).await;
                            }
                        }
                        "exec_result" => {
                            let sid = val.get("script_id").and_then(Value::as_i64).unwrap_or(0);
                            let phase = val.get("phase").and_then(Value::as_str).unwrap_or("");
                            let detail = val.get("detail").and_then(Value::as_str).unwrap_or("Execution rejected.");
                            if let Some(tx_reply) = pending.remove(&sid) {
                                if phase == "submitted" {
                                    let _ = tx_reply.send(Ok(()));
                                } else {
                                    let _ = tx_reply.send(Err(detail.to_string()));
                                }
                            }
                        }
                        "log" => {
                            let level = val.get("level").and_then(Value::as_str).unwrap_or("info");
                            let text = val.get("text").and_then(Value::as_str).unwrap_or("");
                            if !text.is_empty() {
                                on_log(RelapseLogEvent {
                                    socket_path: socket_path.to_string_lossy().into_owned(),
                                    profile: profile_name.clone(),
                                    level: map_level(level).into(),
                                    text: text.to_string(),
                                });
                            }
                        }
                        "error" => {
                            let detail = val.get("detail").and_then(Value::as_str).unwrap_or("Executor error");
                            on_log(RelapseLogEvent {
                                socket_path: socket_path.to_string_lossy().into_owned(),
                                profile: profile_name.clone(),
                                level: "Error".into(),
                                text: detail.to_string(),
                            });
                            break;
                        }
                        _ => {}
                    }
                }
                cmd = rx.recv() => {
                    match cmd {
                        Some(ClientCommand::Shutdown) | None => {
                            shutdown = true;
                            break;
                        }
                        Some(ClientCommand::SetOutputRedirect(enabled)) => {
                            if redirect_enabled != enabled {
                                redirect_enabled = enabled;
                                if ready && session > 0 {
                                    start_bridges(
                                        &socket_path,
                                        &profile_name,
                                        ready,
                                        session,
                                        redirect_enabled,
                                        &mut next_script_id,
                                        &mut writer,
                                        &snapshot,
                                        &http,
                                        &on_change,
                                        &on_log,
                                        &on_clear,
                                        &mut output_bridge_task,
                                        &mut console_bridge_task,
                                    ).await;
                                } else {
                                    snapshot.lock().unwrap().output_state =
                                        if enabled { "waiting" } else { "off" }.into();
                                    on_change();
                                }
                            }
                        }
                        Some(ClientCommand::Execute { name, source, use_redirect, reply }) => {
                            if !ready || session <= 0 {
                                let _ = reply.send(Err(format!("Profile '{}' is not ready (waiting for a game).", profile_name)));
                                continue;
                            }
                            if pending.len() >= 16 {
                                let _ = reply.send(Err("Too many pending executions.".into()));
                                continue;
                            }
                            let output_ready = snapshot.lock().unwrap().output_ready;
                            let safe_name = clamp_script_name(&name);
                            let (exec_name, exec_source) = if use_redirect && redirect_enabled && output_ready {
                                (
                                    "relapsegtk-execute.luau".to_string(),
                                    format!(
                                        "getgenv().__relapsegtk_session_v2.execute({},{})",
                                        lua_quote(&source),
                                        lua_quote(safe_name)
                                    ),
                                )
                            } else {
                                (safe_name.to_string(), source)
                            };
                            let sid = next_script_id;
                            next_script_id += 1;
                            let req = json!({
                                "op": "execute",
                                "script_id": sid,
                                "session": session,
                                "name": exec_name,
                                "source": exec_source
                            });
                            if let Err(e) = writer.send_json(&req).await {
                                let _ = reply.send(Err(e));
                                break;
                            }
                            pending.insert(sid, reply);
                        }
                    }
                }
            }
        }

        if let Some(t) = output_bridge_task.take() {
            t.abort();
        }
        if let Some(t) = console_bridge_task.take() {
            t.abort();
        }
        for (_, tx_reply) in pending.drain() {
            let _ = tx_reply.send(Err("Relapse client disconnected.".into()));
        }
        {
            let mut s = snapshot.lock().unwrap();
            s.state = "disconnected".into();
            s.ready = false;
            s.session = 0;
            s.output_ready = false;
            s.output_state = if redirect_enabled { "waiting" } else { "off" }.into();
        }
        on_change();

        if shutdown {
            break;
        }
        sleep(Duration::from_millis(800)).await;
    }

    alive.store(false, Ordering::SeqCst);
    on_change();
}

#[cfg(unix)]
async fn run_output_bridge<FNotify, FLog>(
    socket_path: PathBuf,
    profile: String,
    snapshot: Arc<Mutex<ClientSnapshot>>,
    on_change: Arc<FNotify>,
    on_log: Arc<FLog>,
) where
    FNotify: Fn() + Send + Sync + 'static,
    FLog: Fn(RelapseLogEvent) + Send + Sync + 'static,
{
    let socket_str = socket_path.to_string_lossy().into_owned();
    let deadline = tokio::time::Instant::now() + Duration::from_secs(12);
    let mut channel = None;
    while tokio::time::Instant::now() < deadline {
        if let Ok(ch) = connect_channel(&socket_path, "relapsegtk.session.v2", 1500).await {
            channel = Some(ch);
            break;
        }
        sleep(Duration::from_millis(250)).await;
    }
    let Some(mut ch) = channel else {
        let mut s = snapshot.lock().unwrap();
        s.output_ready = false;
        s.output_state = "failed".into();
        drop(s);
        on_change();
        return;
    };

    if ch
        .writer
        .send_json(&json!({ "op": "configure", "version": 2, "redirect": true }))
        .await
        .is_err()
    {
        snapshot.lock().unwrap().output_state = "failed".into();
        on_change();
        return;
    }

    while let Ok(val) = ch.reader.read_json().await {
        let ty = val.get("type").and_then(Value::as_str).unwrap_or("");
        match ty {
            "configured" => {
                if val.get("version").and_then(Value::as_u64) == Some(2) {
                    let redir = val.get("redirect").and_then(Value::as_bool).unwrap_or(false);
                    {
                        let mut s = snapshot.lock().unwrap();
                        s.output_ready = redir;
                        s.output_state = if redir { "ready" } else { "off" }.into();
                    }
                    on_change();
                }
            }
            "output" => {
                if let Some(dropped) = val.get("dropped").and_then(Value::as_u64) {
                    if dropped > 0 {
                        on_log(RelapseLogEvent {
                            socket_path: socket_str.clone(),
                            profile: profile.clone(),
                            level: "Warning".into(),
                            text: format!("{dropped} messages dropped: output arrived too quickly."),
                        });
                    }
                }
                if let Some(entries) = val.get("entries").and_then(Value::as_array) {
                    for entry in entries {
                        let level = entry.get("level").and_then(Value::as_str).unwrap_or("print");
                        let text = entry.get("text").and_then(Value::as_str).unwrap_or("");
                        on_log(RelapseLogEvent {
                            socket_path: socket_str.clone(),
                            profile: profile.clone(),
                            level: map_level(level).into(),
                            text: text.to_string(),
                        });
                    }
                }
            }
            _ => {}
        }
    }

    {
        let mut s = snapshot.lock().unwrap();
        s.output_ready = false;
        if s.ready {
            s.output_state = "failed".into();
        }
    }
    on_change();
}

#[cfg(unix)]
async fn run_console_bridge<FNotify, FLog, FClear>(
    socket_path: PathBuf,
    profile: String,
    snapshot: Arc<Mutex<ClientSnapshot>>,
    http: reqwest::Client,
    on_change: Arc<FNotify>,
    on_log: Arc<FLog>,
    on_clear: Arc<FClear>,
) where
    FNotify: Fn() + Send + Sync + 'static,
    FLog: Fn(RelapseLogEvent) + Send + Sync + 'static,
    FClear: Fn(String) + Send + Sync + 'static,
{
    let socket_str = socket_path.to_string_lossy().into_owned();
    let deadline = tokio::time::Instant::now() + Duration::from_secs(12);
    let mut channel = None;
    while tokio::time::Instant::now() < deadline {
        if let Ok(ch) = connect_channel(&socket_path, "relapsegtk.console.v3", 1500).await {
            channel = Some(ch);
            break;
        }
        sleep(Duration::from_millis(250)).await;
    }
    let Some(mut ch) = channel else {
        return;
    };

    let mut last_place_id: Option<u64> = None;

    while let Ok(val) = ch.reader.read_json().await {
        let ty = val.get("type").and_then(Value::as_str).unwrap_or("");
        match ty {
            "place" => {
                let place_id = val
                    .get("placeId")
                    .and_then(Value::as_str)
                    .and_then(|s| s.parse::<u64>().ok())
                    .filter(|&p| p > 0);
                let job_id = val
                    .get("jobId")
                    .and_then(Value::as_str)
                    .filter(|s| !s.is_empty())
                    .map(str::to_string);
                let name = val
                    .get("name")
                    .and_then(Value::as_str)
                    .filter(|s| !s.is_empty())
                    .map(str::to_string);

                let changed_place = place_id != last_place_id;
                last_place_id = place_id;

                {
                    let mut s = snapshot.lock().unwrap();
                    s.place_id = place_id;
                    s.job_id = job_id;
                    if name.is_some() {
                        s.place_name = name;
                    } else if changed_place {
                        s.place_name = None;
                    }
                    if changed_place {
                        s.universe_id = None;
                    }
                }
                on_change();

                if changed_place {
                    if let Some(pid) = place_id {
                        let http_c = http.clone();
                        let snap_c = Arc::clone(&snapshot);
                        let oc = Arc::clone(&on_change);
                        tauri::async_runtime::spawn(async move {
                            if let Some(uid) = lookup_universe_id(&http_c, pid).await {
                                let mut s = snap_c.lock().unwrap();
                                if s.place_id == Some(pid) {
                                    s.universe_id = Some(uid);
                                    drop(s);
                                    oc();
                                }
                            }
                        });
                    }
                }
            }
            "print" => {
                let level = val.get("level").and_then(Value::as_str).unwrap_or("print");
                let text = val.get("text").and_then(Value::as_str).unwrap_or("");
                on_log(RelapseLogEvent {
                    socket_path: socket_str.clone(),
                    profile: profile.clone(),
                    level: map_level(level).into(),
                    text: text.to_string(),
                });
            }
            "clear" => {
                on_clear(profile.clone());
            }
            _ => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quotes_lua_strings_safely() {
        assert_eq!(lua_quote("print(\"hi\")\n"), "\"print(\\\"hi\\\")\\010\"");
        assert_eq!(lua_quote("a\\b"), "\"a\\\\b\"");
        assert_eq!(lua_quote("unicode 🚀"), "\"unicode 🚀\"");
    }

    #[test]
    fn infers_profile_name() {
        assert_eq!(
            infer_profile_from_socket(std::path::Path::new("/tmp/relapse-Default.sock")).as_deref(),
            Some("Default")
        );
        assert_eq!(
            infer_profile_from_socket(std::path::Path::new("/tmp/relapse.sock")),
            None
        );
    }
}
