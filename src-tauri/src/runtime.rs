use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use crate::desktop::{cat_screen_edge, set_pet_cursor_ignored};
use crate::input::{self, InputState, Pulse, RawInput};
use crate::keyboard_layout::{self, Snapshot};
use crate::platform;
use crate::presence::{Presence, PresenceAction};
use crate::settings::{self, Settings, WindowPos};

const X11_REQUIRED: &str = "The desktop cat and global input require an X11 session.";
const CONNECTION_UNAVAILABLE: &str = "Could not load the connection configuration.";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Permissions {
    pub input_monitoring: bool,
    pub supported: bool,
    pub listener_running: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub permissions: Permissions,
    pub paused: bool,
    pub system_privacy: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Cursor {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Frame {
    pub seq: u64,
    pub keys: Vec<String>,
    pub buttons: Vec<String>,
    pub cursor: Cursor,
    pub pulses: Vec<Pulse>,
    pub privacy: bool,
    pub typing_active: bool,
    pub system_privacy: bool,
    pub paused: bool,
    pub permissions: Permissions,
}

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HitRegion {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    #[serde(default)]
    pub recovery: bool,
}

impl HitRegion {
    fn contains(&self, x: f64, y: f64) -> bool {
        x >= self.x
            && y >= self.y
            && x <= self.x + self.width.max(0.0)
            && y <= self.y + self.height.max(0.0)
    }
}

struct Inner {
    app: AppHandle,
    store_path: PathBuf,
    settings: Mutex<Settings>,
    keyboard_layout: Mutex<Option<Snapshot>>,
    #[cfg(target_os = "macos")]
    keyboard_layout_probe: Mutex<keyboard_layout::Probe>,
    #[cfg(target_os = "macos")]
    keyboard_layout_refresh_pending: AtomicBool,
    window_pos: Mutex<Option<WindowPos>>,
    input: Mutex<InputState>,
    regions: Mutex<Vec<HitRegion>>,
    permissions: Mutex<Permissions>,
    presence: Mutex<Presence>,
    ignored: AtomicBool,
    dragging: AtomicBool,
    seq: AtomicU64,
    last_save: Mutex<Instant>,
    mcp_stops: Mutex<Vec<Arc<AtomicBool>>>,
}

#[derive(Clone)]
pub struct Runtime {
    inner: Arc<Inner>,
}

impl Runtime {
    pub fn new(app: AppHandle) -> Result<Self, String> {
        let data_dir = app
            .path()
            .app_data_dir()
            .map_err(|error| error.to_string())?;
        fs::create_dir_all(&data_dir).map_err(|error| error.to_string())?;
        let store_path = settings::store_path(&data_dir);
        let loaded = settings::load(&store_path);
        let supported = platform::supported();
        let granted = supported && platform::input_monitoring_granted();
        let message = if !supported {
            if cfg!(target_os = "linux") {
                X11_REQUIRED.to_string()
            } else {
                "Global keyboard and mouse are not supported on this system.".to_string()
            }
        } else if !granted {
            "Open System Settings → Privacy & Security → Input Monitoring, enable Catz, then restart the app."
                .to_string()
        } else {
            "Connecting to keyboard and mouse…".to_string()
        };

        Ok(Self {
            inner: Arc::new(Inner {
                app,
                store_path,
                settings: Mutex::new(loaded.settings),
                keyboard_layout: Mutex::new(None),
                #[cfg(target_os = "macos")]
                keyboard_layout_probe: Mutex::new(keyboard_layout::Probe::new()),
                #[cfg(target_os = "macos")]
                keyboard_layout_refresh_pending: AtomicBool::new(false),
                window_pos: Mutex::new(loaded.window),
                input: Mutex::new(InputState::default()),
                regions: Mutex::new(Vec::new()),
                permissions: Mutex::new(Permissions {
                    input_monitoring: granted,
                    supported,
                    listener_running: false,
                    message,
                }),
                presence: Mutex::new(Presence::default()),
                ignored: AtomicBool::new(true),
                dragging: AtomicBool::new(false),
                seq: AtomicU64::new(0),
                last_save: Mutex::new(Instant::now() - Duration::from_secs(5)),
                mcp_stops: Mutex::new(Vec::new()),
            }),
        })
    }

    pub fn settings(&self) -> Settings {
        self.inner
            .settings
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    pub fn permissions(&self) -> Permissions {
        self.inner
            .permissions
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    pub(crate) fn keyboard_layout(&self) -> Option<Snapshot> {
        self.inner
            .keyboard_layout
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    fn publish_keyboard_layout(&self, snapshot: Option<Snapshot>) {
        {
            let mut layout = self
                .inner
                .keyboard_layout
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            self.clear_keyboard_input();
            layout.clone_from(&snapshot);
        }
        let _ = self.inner.app.emit(keyboard_layout::EVENT, snapshot);
        self.emit_frame();
    }

    fn clear_keyboard_input(&self) {
        self.inner
            .input
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clear_keyboard();
    }

    #[cfg(target_os = "macos")]
    fn refresh_keyboard_layout_on_main_thread(&self) {
        let pending = &self.inner.keyboard_layout_refresh_pending;
        if pending.swap(true, Ordering::AcqRel) {
            return;
        }
        let runtime = self.clone();
        // TIS reads the AppKit input context. Keep at most one refresh queued.
        let scheduled = self.inner.app.run_on_main_thread(move || {
            let snapshot = runtime
                .inner
                .keyboard_layout_probe
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .refresh(Instant::now());
            if let Some(snapshot) = snapshot {
                runtime.publish_keyboard_layout(snapshot);
            }
            runtime
                .inner
                .keyboard_layout_refresh_pending
                .store(false, Ordering::Release);
        });
        if scheduled.is_err() {
            pending.store(false, Ordering::Release);
        }
    }

    pub fn status(&self) -> Status {
        let settings = self.settings();
        Status {
            permissions: self.permissions(),
            paused: settings.paused,
            system_privacy: false,
        }
    }

    pub fn frame(&self) -> Frame {
        let settings = self.settings();
        let (cursor_x, cursor_y) = self.cursor_scene().unwrap_or((0.0, 0.0));
        let input = self
            .inner
            .input
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let paused = settings.paused;
        let privacy = settings.privacy_mode;
        let typing_active = privacy && input.typing_active();
        Frame {
            seq: self.inner.seq.fetch_add(1, Ordering::Relaxed) + 1,
            keys: if paused || privacy {
                Vec::new()
            } else {
                input.sorted_keys()
            },
            buttons: if paused || privacy {
                Vec::new()
            } else {
                input.sorted_buttons()
            },
            cursor: Cursor {
                x: cursor_x,
                y: cursor_y,
            },
            pulses: if paused || privacy {
                Vec::new()
            } else {
                input.pulses()
            },
            privacy,
            typing_active,
            system_privacy: false,
            paused,
            permissions: self.permissions(),
        }
    }

    pub fn emit_frame(&self) {
        let frame = self.frame();
        let _ = self.inner.app.emit_to("main", "pet-input", frame);
    }

    pub fn emit_settings(&self) {
        let _ = self.inner.app.emit("pet-settings", self.settings());
    }

    pub fn emit_status(&self) {
        let _ = self.inner.app.emit("panel-status", self.status());
    }

    pub fn start(&self) {
        if self.main_window().is_none() {
            return;
        }
        self.start_input();
        self.start_ticker();
        self.restart_mcp_watchers();
    }

    fn start_input(&self) {
        if !self.permissions().supported {
            return;
        }
        if !platform::input_monitoring_granted() {
            self.set_listener_state(false, "Grant Input Monitoring, then restart the app.");
            return;
        }

        let receiver = input::start_listener();
        self.set_listener_state(true, "Listening for keyboard and mouse.");
        let runtime = self.clone();
        std::thread::Builder::new()
            .name("catz-input-events".into())
            .spawn(move || {
                for raw in receiver {
                    if let RawInput::Error(error) = raw {
                        #[cfg(target_os = "linux")]
                        runtime.check_linux_drag_release();
                        runtime.set_listener_state(
                            false,
                            format!("Input sync disconnected: {error}"),
                        );
                        continue;
                    }
                    if let RawInput::Button {
                        code,
                        pressed: false,
                    } = &raw
                    {
                        if code == "MouseLeft" {
                            runtime.finish_drag();
                        }
                    }
                    runtime
                        .inner
                        .input
                        .lock()
                        .unwrap_or_else(|e| e.into_inner())
                        .handle(raw);
                    runtime.refresh_hit_test();
                    runtime.emit_frame();
                }
            })
            .expect("failed to spawn input event thread");
    }

    fn start_ticker(&self) {
        let runtime = self.clone();
        std::thread::Builder::new()
            .name("catz-frame-ticker".into())
            .spawn(move || {
                #[cfg(not(target_os = "macos"))]
                let mut keyboard_layout = keyboard_layout::Probe::new();
                #[cfg(target_os = "macos")]
                let mut next_layout_refresh = Instant::now();
                let mut last_emit = Instant::now() - Duration::from_secs(1);
                #[cfg(target_os = "macos")]
                let mut last_permission_check = Instant::now();
                loop {
                    std::thread::sleep(Duration::from_millis(16));
                    let now = Instant::now();
                    #[cfg(not(target_os = "macos"))]
                    if let Some(snapshot) = keyboard_layout.refresh(now) {
                        runtime.publish_keyboard_layout(snapshot);
                    }
                    #[cfg(target_os = "macos")]
                    if now >= next_layout_refresh {
                        next_layout_refresh = now + keyboard_layout::REFRESH_INTERVAL;
                        runtime.refresh_keyboard_layout_on_main_thread();
                    }
                    // AppKit can finish tracking a window drag without a global event tap.
                    #[cfg(target_os = "macos")]
                    if runtime.is_dragging() && !platform::primary_mouse_button_pressed() {
                        runtime.finish_drag();
                    }
                    #[cfg(target_os = "linux")]
                    runtime.check_linux_drag_release();
                    #[cfg(target_os = "macos")]
                    if last_permission_check.elapsed() >= Duration::from_secs(1) {
                        last_permission_check = Instant::now();
                        if runtime.refresh_permissions() {
                            runtime.emit_status();
                        }
                    }
                    let expired = runtime.presence().expired(now);
                    if let Some(id) = expired {
                        runtime.finish_pet_motion(id);
                    }
                    runtime.refresh_hit_test();
                    if last_emit.elapsed() >= Duration::from_millis(33)
                        && runtime.main_visible()
                    {
                        #[cfg(target_os = "macos")]
                        runtime
                            .inner
                            .input
                            .lock()
                            .unwrap_or_else(|e| e.into_inner())
                            .reconcile_keys(Instant::now(), rdev::is_key_down);
                        runtime.emit_frame();
                        last_emit = Instant::now();
                    }
                }
            })
            .expect("failed to spawn frame ticker");
    }

    fn main_window(&self) -> Option<tauri::WebviewWindow> {
        self.inner.app.get_webview_window("main")
    }

    pub(crate) fn desktop_available(&self) -> bool {
        self.main_window().is_some()
    }

    pub(crate) fn notifications_available(&self) -> bool {
        self.desktop_available() && self.inner.app.try_state::<crate::notify::NotifyInfo>().is_some()
    }

    pub(crate) fn require_desktop(&self) -> Result<(), String> {
        if self.desktop_available() {
            return Ok(());
        }
        let message = if cfg!(target_os = "linux") {
            X11_REQUIRED
        } else {
            CONNECTION_UNAVAILABLE
        };
        Err(message.into())
    }

    pub(crate) fn require_notifications(&self) -> Result<(), String> {
        self.require_desktop()?;
        if !self.notifications_available() {
            return Err(CONNECTION_UNAVAILABLE.into());
        }
        Ok(())
    }

    fn main_visible(&self) -> bool {
        self.main_window()
            .and_then(|window| window.is_visible().ok())
            .unwrap_or(false)
    }

    pub fn cursor_scene(&self) -> Option<(f64, f64)> {
        let window = self.main_window()?;
        let scale = window.scale_factor().ok().filter(|s| *s > 0.0)?;
        let position = window.outer_position().ok()?;
        #[cfg(target_os = "linux")]
        let (x, y) = {
            let cursor = window.cursor_position().ok()?;
            (cursor.x, cursor.y)
        };
        #[cfg(not(target_os = "linux"))]
        let (x, y) = platform::cursor_position(scale)?;
        Some(((x - position.x as f64) / scale, (y - position.y as f64) / scale))
    }

    pub fn set_hit_regions(&self, regions: Vec<HitRegion>) {
        *self
            .inner
            .regions
            .lock()
            .unwrap_or_else(|e| e.into_inner()) = regions;
        self.refresh_hit_test();
    }

    #[cfg(target_os = "linux")]
    pub(crate) fn ignores_cursor_events(&self) -> bool {
        self.inner.ignored.load(Ordering::Relaxed)
    }

    pub fn refresh_hit_test(&self) {
        let Some(window) = self.main_window() else {
            return;
        };
        if !window.is_visible().unwrap_or(false) {
            return;
        }
        let ignore = if self.presence().active() {
            true
        } else if self.is_dragging() {
            false
        } else {
            let settings = self.settings();
            let Some((x, y)) = self.cursor_scene() else {
                return;
            };
            let regions = self
                .inner
                .regions
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            let inside = if settings.click_through {
                regions
                    .iter()
                    .any(|region| region.recovery && region.contains(x, y))
            } else {
                regions.iter().any(|region| region.contains(x, y))
            };
            !inside
        };

        if self
            .inner
            .ignored
            .swap(ignore, Ordering::Relaxed)
            != ignore
        {
            set_pet_cursor_ignored(&window, ignore);
        }
    }

    pub fn set_dragging(&self, dragging: bool) {
        self.inner.dragging.store(dragging, Ordering::Relaxed);
        self.refresh_hit_test();
        if !dragging {
            self.save_window_position();
        }
    }

    pub fn is_dragging(&self) -> bool {
        self.inner.dragging.load(Ordering::Relaxed)
    }

    #[cfg(target_os = "linux")]
    fn check_linux_drag_release(&self) {
        if !self.is_dragging() {
            return;
        }
        // The window manager can complete a GTK drag without an XRecord listener.
        let runtime = self.clone();
        let _ = self.inner.app.run_on_main_thread(move || {
            if runtime.is_dragging() && platform::primary_mouse_button_pressed() != Some(true) {
                runtime.finish_drag();
            }
        });
    }

    fn finish_drag(&self) {
        if self.inner.dragging.swap(false, Ordering::Relaxed) {
            self.refresh_hit_test();
            self.save_window_position();
            self.play_edge_peek();
        }
    }

    pub fn update_settings(&self, patch: &Value) -> Result<Settings, String> {
        let (next, layout_changed) = {
            let mut settings = self
                .inner
                .settings
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            let next = settings.merged_with(patch)?;
            if next.mcp_servers != settings.mcp_servers {
                self.require_desktop()?;
            }
            if next == *settings {
                return Ok(next);
            }
            let layout_changed = next.keyboard_layout != settings.keyboard_layout;
            *settings = next.clone();
            (next, layout_changed)
        };
        if next.paused || next.privacy_mode {
            self.inner
                .input
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .clear();
        } else if layout_changed {
            self.clear_keyboard_input();
        }
        self.apply_window_settings(&next);
        self.save_now();
        crate::desktop::refresh_tray_menu(&self.inner.app);
        self.restart_mcp_watchers();
        self.emit_settings();
        self.emit_status();
        self.emit_frame();
        Ok(next)
    }

    pub fn apply_window_settings(&self, settings: &Settings) {
        let Some(window) = self.main_window() else {
            return;
        };
        let _ = window.set_always_on_top(settings.always_on_top);
        #[cfg(target_os = "windows")]
        {
            if let Ok(hwnd) = window.hwnd() {
                platform::set_capture_excluded(hwnd.0 as isize, settings.privacy_mode);
            }
        }
        #[cfg(not(target_os = "windows"))]
        {
            let _ = settings;
        }
        self.refresh_hit_test();
    }

    pub fn set_listener_state(&self, running: bool, message: impl Into<String>) {
        {
            let mut permissions = self
                .inner
                .permissions
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            permissions.input_monitoring = permissions.supported && platform::input_monitoring_granted();
            permissions.listener_running = running && permissions.input_monitoring;
            permissions.message = message.into();
        }
        self.emit_status();
    }

    #[cfg(target_os = "macos")]
    pub fn refresh_permissions(&self) -> bool {
        let granted = platform::input_monitoring_granted();
        {
            let mut permissions = self
                .inner
                .permissions
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            if permissions.input_monitoring == granted {
                return false;
            }
            permissions.input_monitoring = granted;
            if !granted {
                permissions.listener_running = false;
            }
        }
        if !granted {
            self.inner.input.lock().unwrap_or_else(|e| e.into_inner()).clear();
        }
        true
    }

    #[cfg(target_os = "macos")]
    pub fn setup_input_monitoring(&self) -> std::io::Result<()> {
        let result = platform::setup_input_monitoring();
        self.refresh_permissions();
        self.emit_status();
        result
    }

    pub fn toggle_pause(&self) {
        let paused = self.settings().paused;
        let _ = self.update_settings(&json!({ "paused": !paused }));
    }

    pub fn toggle_privacy(&self) {
        let privacy = self.settings().privacy_mode;
        let _ = self.update_settings(&json!({ "privacyMode": !privacy }));
    }

    pub fn toggle_visible(&self) {
        self.change_visibility(None);
    }

    pub fn show_main(&self) {
        self.change_visibility(Some(true));
    }

    pub fn hide_main(&self) {
        self.change_visibility(Some(false));
    }

    fn presence(&self) -> std::sync::MutexGuard<'_, Presence> {
        self.inner.presence.lock().unwrap_or_else(|error| error.into_inner())
    }

    pub(crate) fn pet_presence(&self) -> PresenceAction {
        self.presence().action()
    }

    fn change_visibility(&self, desired: Option<bool>) {
        let runtime = self.clone();
        let _ = self.inner.app.run_on_main_thread(move || {
            let Some(window) = runtime.main_window() else {
                return;
            };
            let current = runtime.presence().action().visible;
            let visible = desired.unwrap_or(!current);
            let is_visible = window.is_visible().unwrap_or(current);
            if current == visible && is_visible == visible && !runtime.presence().active() {
                return;
            }
            let settings = runtime.settings();
            let animate = desired.is_none() && !settings.reduced_motion && !settings.paused;
            let edge = if animate { cat_screen_edge(&window, settings.scale) } else { None };
            let action = runtime.presence().change(visible, animate, edge, Instant::now());
            runtime.apply_presence(&window, action, is_visible);
        });
    }

    fn play_edge_peek(&self) {
        let runtime = self.clone();
        let _ = self.inner.app.run_on_main_thread(move || {
            let settings = runtime.settings();
            if settings.paused || settings.reduced_motion {
                return;
            }
            let Some(window) = runtime.main_window().filter(|w| w.is_visible().unwrap_or(false)) else {
                return;
            };
            let Some(edge) = cat_screen_edge(&window, settings.scale) else {
                return;
            };
            let action = runtime.presence().peek(edge, Instant::now());
            if let Some(action) = action {
                runtime.apply_presence(&window, action, true);
            }
        });
    }

    fn apply_presence(&self, window: &WebviewWindow, action: PresenceAction, was_visible: bool) {
        if action.motion.is_some() || action.visible {
            self.inner.ignored.store(true, Ordering::Relaxed);
            set_pet_cursor_ignored(window, true);
        }
        if action.visible && !was_visible {
            let _ = window.show();
        }
        let sent = self.inner.app.emit_to("main", "pet-action", action).is_ok();
        crate::tray_popup::refresh(&self.inner.app);
        if action.motion.is_some() {
            if !sent {
                self.settle_presence(action.id);
            }
        } else if action.visible {
            self.refresh_hit_test();
        } else {
            let _ = window.hide();
        }
        if action.visible {
            self.emit_frame();
        }
    }

    pub(crate) fn finish_pet_motion(&self, id: u64) {
        let runtime = self.clone();
        let _ = self.inner.app.run_on_main_thread(move || runtime.settle_presence(id));
    }

    fn settle_presence(&self, id: u64) {
        let visible = self.presence().finish(id);
        match visible {
            Some(true) => self.refresh_hit_test(),
            Some(false) => {
                if let Some(window) = self.main_window() {
                    let _ = window.hide();
                }
            }
            None => {}
        }
    }

    pub fn saved_window_position(&self) -> Option<WindowPos> {
        *self
            .inner
            .window_pos
            .lock()
            .unwrap_or_else(|e| e.into_inner())
    }

    pub fn remember_window_position(&self, x: i32, y: i32) {
        {
            let mut position = self
                .inner
                .window_pos
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            *position = Some(WindowPos { x, y });
        }
        let should_save = {
            let last = self
                .inner
                .last_save
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            last.elapsed() >= Duration::from_millis(500)
        };
        if should_save {
            self.save_now();
        }
    }

    pub fn save_window_position(&self) {
        if let Some(window) = self.main_window() {
            if let Ok(position) = window.outer_position() {
                let mut saved = self
                    .inner
                    .window_pos
                    .lock()
                    .unwrap_or_else(|e| e.into_inner());
                *saved = Some(WindowPos {
                    x: position.x,
                    y: position.y,
                });
            }
        }
        self.save_now();
    }

    pub fn save_now(&self) {
        if let Err(error) = self.flush_settings() {
            eprintln!("failed to save settings: {error}");
        }
    }

    pub fn flush_settings(&self) -> Result<(), String> {
        let mut last_save = self
            .inner
            .last_save
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let settings = self.settings();
        let position = self.saved_window_position();
        settings::save(&self.inner.store_path, &settings, position)?;
        *last_save = Instant::now();
        Ok(())
    }

    fn restart_mcp_watchers(&self) {
        if platform::MAC_APP_STORE || !self.desktop_available() {
            return;
        }
        {
            let mut stops = self
                .inner
                .mcp_stops
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            for stop in stops.drain(..) {
                stop.store(true, Ordering::Relaxed);
            }
        }

        let servers = self
            .settings()
            .mcp_servers
            .into_iter()
            .filter(|server| server.enabled && server.watch_tool.is_some())
            .collect::<Vec<_>>();
        for server in servers {
            let stop = Arc::new(AtomicBool::new(false));
            let stop_for_thread = stop.clone();
            self.inner
                .mcp_stops
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .push(stop);
            let app = self.inner.app.clone();
            std::thread::Builder::new()
                .name(format!("catz-mcp-watch-{}", server.id))
                .spawn(move || {
                    let mut last: Option<String> = None;
                    loop {
                        if stop_for_thread.load(Ordering::Relaxed) {
                            break;
                        }
                        match crate::mcp::call_watch_tool(&server) {
                            Ok(value) => {
                                if last.as_ref().is_some_and(|previous| previous != &value) {
                                    let tool = server.watch_tool.as_deref().unwrap_or("tool");
                                    let _ = app.emit_to(
                                        "main",
                                        "pet-notification",
                                        json!({
                                            "source": server.name,
                                            "message": format!("{tool} changed"),
                                            "changedTool": tool,
                                            "status": "attention",
                                            "taskId": server.id,
                                            "at": crate::input::now_ms(),
                                        }),
                                    );
                                }
                                last = Some(value);
                            }
                            Err(error) => eprintln!("MCP watcher {}: {error}", server.name),
                        }
                        let interval = server.poll_interval_secs.max(5);
                        for _ in 0..interval * 10 {
                            if stop_for_thread.load(Ordering::Relaxed) {
                                return;
                            }
                            std::thread::sleep(Duration::from_millis(100));
                        }
                    }
                })
                .ok();
        }
    }
}
