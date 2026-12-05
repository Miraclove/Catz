use std::ffi::c_void;

use tauri::{
    ipc::{InvokeBody, Request},
    WebviewWindow,
};

const MAX_FRAME_EDGE: u32 = 2048;

extern "C" {
    fn catz_prepare_native_canvas(webview: *mut c_void) -> bool;
    fn catz_prepare_native_popup(webview: *mut c_void);
    fn catz_round_native_window(webview: *mut c_void, radius: f64);
    fn catz_render_native_canvas(
        webview: *mut c_void,
        data: *const u8,
        width: u32,
        height: u32,
    ) -> bool;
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
pub(crate) async fn present_native_canvas(
    window: WebviewWindow,
    request: Request<'_>,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Only the pet window can present desktop frames.".into());
    }
    let dimension = |header| {
        request.headers().get(header)?.to_str().ok()?.parse::<u32>().ok()
    };
    let (Some(width), Some(height), InvokeBody::Raw(frame)) = (
        dimension("x-catz-frame-width"),
        dimension("x-catz-frame-height"),
        request.body(),
    ) else {
        return Err("Expected a desktop frame with RGBA pixels and dimensions.".into());
    };
    if !valid_frame(width, height, frame.len()) {
        return Err("The desktop frame dimensions or pixel count are invalid.".into());
    }

    let frame = frame.clone();
    let (displayed, mut result) = tauri::async_runtime::channel(1);
    window
        .with_webview(move |webview| {
            // AppKit copies the pixels into the image that Core Animation retains.
            let success = unsafe {
                catz_render_native_canvas(webview.inner(), frame.as_ptr(), width, height)
            };
            let _ = displayed.try_send(success);
        })
        .map_err(|error| error.to_string())?;
    if result.recv().await == Some(true) {
        Ok(())
    } else {
        Err("Could not display the desktop frame.".into())
    }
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

fn valid_frame(width: u32, height: u32, byte_count: usize) -> bool {
    (1..=MAX_FRAME_EDGE).contains(&width)
        && (1..=MAX_FRAME_EDGE).contains(&height)
        && byte_count == width as usize * height as usize * 4
}

#[cfg(test)]
mod tests {
    use super::valid_frame;

    #[test]
    fn requires_a_complete_bounded_rgba_frame() {
        assert!(valid_frame(1128, 960, 1128 * 960 * 4));
        assert!(valid_frame(2048, 2048, 2048 * 2048 * 4));
        assert!(!valid_frame(1128, 960, 1128 * 960 * 4 - 1));
        assert!(!valid_frame(2049, 1, 2049 * 4));
        assert!(!valid_frame(0, 960, 0));
        assert!(!valid_frame(u32::MAX, u32::MAX, 0));
    }
}
