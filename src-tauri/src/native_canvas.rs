use std::ffi::c_void;

use tauri::{
    ipc::{InvokeBody, Request},
    WebviewWindow,
};

const MAX_FRAME_BYTES: usize = 3 * 1024 * 1024;
const MAX_FRAME_EDGE: u32 = 2048;
const PNG_MAGIC: &[u8; 8] = b"\x89PNG\r\n\x1a\n";

extern "C" {
    fn catz_prepare_native_canvas(webview: *mut c_void) -> bool;
    fn catz_prepare_native_popup(webview: *mut c_void);
    fn catz_round_native_window(webview: *mut c_void, radius: f64);
    fn catz_render_native_canvas(webview: *mut c_void, data: *const u8, len: usize) -> bool;
    fn catz_set_native_overlay_regions(webview: *mut c_void, regions: *const OverlayRegion, count: usize);
}

#[repr(C)]
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OverlayRegion {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    radius: f64,
    #[serde(default)]
    menu_shadow: bool,
    #[serde(default)]
    diamond: bool,
}

pub(crate) fn prepare(window: &WebviewWindow) -> tauri::Result<()> {
    window.with_webview(|webview| {
        // with_webview supplies a live WKWebView pointer on the main thread.
        if !unsafe { catz_prepare_native_canvas(webview.inner()) } {
            eprintln!("Could not prepare the transparent desktop surface");
        }
    })
}

pub(crate) fn prepare_popup(window: &WebviewWindow) -> tauri::Result<()> {
    window.with_webview(|webview| unsafe { catz_prepare_native_popup(webview.inner()) })
}

pub(crate) fn round_window(window: &WebviewWindow, radius: f64) -> tauri::Result<()> {
    window.with_webview(move |webview| unsafe { catz_round_native_window(webview.inner(), radius) })
}

#[tauri::command]
pub(crate) fn present_native_canvas(window: WebviewWindow, request: Request<'_>) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Only the pet window can present desktop frames.".into());
    }
    let InvokeBody::Raw(frame) = request.body() else {
        return Err("Expected a PNG desktop frame.".into());
    };
    if !valid_frame(frame) {
        return Err("The desktop frame is too large or is invalid.".into());
    }
    let frame = frame.clone();
    window
        .with_webview(move |webview| {
            // AppKit copies the bytes before the frame buffer leaves this callback.
            if !unsafe { catz_render_native_canvas(webview.inner(), frame.as_ptr(), frame.len()) } {
                eprintln!("Could not display a desktop frame");
            }
        })
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub(crate) fn set_native_overlay_regions(window: WebviewWindow, regions: Vec<OverlayRegion>) -> Result<(), String> {
    if !matches!(window.label(), "main" | crate::tray_popup::LABEL)
        || regions.len() > 32
        || regions.iter().any(|region| {
            ![region.x, region.y, region.width, region.height, region.radius]
                .into_iter()
                .all(f64::is_finite)
                || region.width <= 0.0
                || region.height <= 0.0
                || region.radius < 0.0
        })
    {
        return Err("Invalid desktop overlay regions.".into());
    }
    window
        .with_webview(move |webview| {
            // The region array stays alive until AppKit has built the mask.
            unsafe { catz_set_native_overlay_regions(webview.inner(), regions.as_ptr(), regions.len()) }
        })
        .map_err(|error| error.to_string())
}

fn valid_frame(frame: &[u8]) -> bool {
    if !(24..=MAX_FRAME_BYTES).contains(&frame.len())
        || &frame[..8] != PNG_MAGIC
        || &frame[12..16] != b"IHDR"
    {
        return false;
    }
    let width = u32::from_be_bytes([frame[16], frame[17], frame[18], frame[19]]);
    let height = u32::from_be_bytes([frame[20], frame[21], frame[22], frame[23]]);
    (1..=MAX_FRAME_EDGE).contains(&width) && (1..=MAX_FRAME_EDGE).contains(&height)
}
