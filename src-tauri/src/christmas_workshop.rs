use std::io::{Cursor, Write};
use std::path::{Path, PathBuf};

use serde_json::Value;
use tauri::async_runtime::{self, Mutex};
use tauri::ipc::{InvokeBody, Request};
use tauri::{Emitter, Manager, State, WebviewWindow};

use crate::{labels, runtime::Runtime};

const CARD_FILENAME: &str = "Catz-Christmas-Card.png";
const MAX_CARD_BYTES: usize = 8 * 1024 * 1024;
const MAX_CARD_DIMENSION: u32 = 2048;
const INVALID_PNG: &str = "The Christmas card is not a valid PNG.";
static SAVE_DIALOG: Mutex<()> = Mutex::const_new(());

#[tauri::command]
pub fn unwrap_christmas_gift(
    window: WebviewWindow,
    runtime: State<'_, Runtime>,
) -> Result<(), String> {
    check_workshop_source(window.label(), runtime.settings().christmas_theme)?;
    let app = window.app_handle();
    let pet = app
        .get_webview_window("main")
        .ok_or("The pet window is unavailable.")?;
    if !runtime.pet_presence().visible || !pet.is_visible().map_err(|error| error.to_string())? {
        runtime.show_main();
    }
    app.emit_to(pet.label(), "christmas-workshop-open", ())
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn save_christmas_card(
    window: WebviewWindow,
    runtime: State<'_, Runtime>,
    request: Request<'_>,
) -> Result<bool, String> {
    check_workshop_source(window.label(), runtime.settings().christmas_theme)?;
    let _dialog = SAVE_DIALOG
        .try_lock()
        .map_err(|_| "A Christmas card save is already in progress.")?;
    let InvokeBody::Json(body) = request.body() else {
        return Err(INVALID_PNG.into());
    };
    let png = card_bytes(body)?;
    let png = async_runtime::spawn_blocking(move || {
        validate_card(&png)?;
        Ok::<_, String>(png)
    })
    .await
    .map_err(|error| error.to_string())??;

    let settings = runtime.settings();
    check_workshop_source(window.label(), settings.christmas_theme)?;
    if !window.is_visible().map_err(|error| error.to_string())? {
        return Err("Open Settings to save a Christmas card.".into());
    }
    let title = labels::text(&settings.language, "save_christmas_card");
    let selected = choose_card_path(&window, title).await?;
    if selected.is_some() {
        check_workshop_source(window.label(), runtime.settings().christmas_theme)?;
    }
    async_runtime::spawn_blocking(move || save_selected_card(selected.as_deref(), &png))
        .await
        .map_err(|error| error.to_string())?
}

fn check_workshop_source(label: &str, enabled: bool) -> Result<(), String> {
    if label != "settings" {
        return Err("Christmas workshop actions are available in Settings.".into());
    }
    if !enabled {
        return Err("The Christmas workshop is off.".into());
    }
    Ok(())
}

fn card_bytes(body: &Value) -> Result<Vec<u8>, String> {
    let bytes = body
        .get("png")
        .and_then(Value::as_array)
        .ok_or(INVALID_PNG)?;
    if bytes.is_empty() || bytes.len() > MAX_CARD_BYTES {
        return Err("The Christmas card must be between 1 byte and 8 MiB.".into());
    }
    bytes
        .iter()
        .map(|byte| {
            byte.as_u64()
                .and_then(|number| u8::try_from(number).ok())
                .ok_or_else(|| INVALID_PNG.into())
        })
        .collect()
}

fn validate_card(bytes: &[u8]) -> Result<(), String> {
    if bytes.len() > MAX_CARD_BYTES {
        return Err("The Christmas card exceeds 8 MiB.".into());
    }
    let mut input = Cursor::new(bytes);
    let mut options = png::DecodeOptions::default();
    options.set_ignore_adler32(false);
    options.set_skip_ancillary_crc_failures(false);
    let mut decoder = png::Decoder::new_with_options(&mut input, options);
    decoder.set_limits(png::Limits {
        bytes: MAX_CARD_BYTES,
    });

    let (width, height) = decoder.read_header_info().map_err(|_| INVALID_PNG)?.size();
    if width > MAX_CARD_DIMENSION || height > MAX_CARD_DIMENSION {
        return Err("The Christmas card exceeds 2048 pixels on either side.".into());
    }
    let mut reader = decoder.read_info().map_err(|_| INVALID_PNG)?;
    if reader.info().animation_control.is_some() {
        return Err("The Christmas card must be a still PNG.".into());
    }
    while reader.next_row().map_err(|_| INVALID_PNG)?.is_some() {}
    reader.finish().map_err(|_| INVALID_PNG)?;
    drop(reader);
    if input.position() != bytes.len() as u64 {
        return Err(INVALID_PNG.into());
    }
    Ok(())
}

#[cfg(not(windows))]
async fn choose_card_path(
    window: &WebviewWindow,
    title: &'static str,
) -> Result<Option<PathBuf>, String> {
    let (sender, mut receiver) = async_runtime::channel(1);
    let parent = window.clone();
    window
        .run_on_main_thread(move || {
            #[cfg(target_os = "macos")]
            if let Err(error) = macos_save_dialog(&parent, title, sender.clone()) {
                let _ = sender.try_send(Err(error));
            }
            #[cfg(not(target_os = "macos"))]
            gtk::glib::MainContext::default().spawn_local(async move {
                let _ = sender.try_send(gtk_save_dialog(&parent, title).await);
            });
        })
        .map_err(|error| error.to_string())?;
    receiver
        .recv()
        .await
        .ok_or_else(|| "The save dialog ended without a result.".to_string())?
}

#[cfg(windows)]
async fn choose_card_path(
    window: &WebviewWindow,
    title: &'static str,
) -> Result<Option<PathBuf>, String> {
    let owner = window.hwnd().map_err(|error| error.to_string())?.0 as isize;
    async_runtime::spawn_blocking(move || windows_save_dialog(owner, title))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

#[cfg(windows)]
fn windows_save_dialog(owner: isize, title: &str) -> windows::core::Result<Option<PathBuf>> {
    use std::ffi::OsString;
    use std::os::windows::ffi::OsStringExt;

    use windows::core::{w, HRESULT, HSTRING};
    use windows::Win32::Foundation::{ERROR_CANCELLED, E_POINTER, HWND};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE,
    };
    use windows::Win32::UI::Shell::{
        Common::COMDLG_FILTERSPEC, FileSaveDialog, IFileSaveDialog, FOS_FORCEFILESYSTEM,
        FOS_OVERWRITEPROMPT, SIGDN_FILESYSPATH,
    };

    // The dialog runs in a COM apartment on this worker with Settings as its owner.
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE).ok()?;
        let result = (|| {
            let dialog: IFileSaveDialog =
                CoCreateInstance(&FileSaveDialog, None, CLSCTX_INPROC_SERVER)?;
            dialog.SetOptions(dialog.GetOptions()? | FOS_FORCEFILESYSTEM | FOS_OVERWRITEPROMPT)?;
            dialog.SetFileTypes(&[COMDLG_FILTERSPEC {
                pszName: w!("PNG"),
                pszSpec: w!("*.png"),
            }])?;
            dialog.SetDefaultExtension(w!("png"))?;
            dialog.SetFileName(&HSTRING::from(CARD_FILENAME))?;
            dialog.SetTitle(&HSTRING::from(title))?;
            match dialog.Show(Some(HWND(owner as *mut _))) {
                Err(error) if error.code() == HRESULT::from_win32(ERROR_CANCELLED.0) => {
                    return Ok(None);
                }
                result => result?,
            }
            let wide_path = dialog.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
            if wide_path.is_null() {
                return Err(E_POINTER.into());
            }
            let path = PathBuf::from(OsString::from_wide(wide_path.as_wide()));
            CoTaskMemFree(Some(wide_path.0.cast()));
            Ok(Some(path))
        })();
        CoUninitialize();
        result
    }
}

#[cfg(target_os = "macos")]
fn macos_save_dialog(
    window: &WebviewWindow,
    title: &str,
    sender: async_runtime::Sender<Result<Option<PathBuf>, String>>,
) -> Result<(), String> {
    use std::ffi::{CStr, OsStr};
    use std::os::unix::ffi::OsStrExt;

    use block2::RcBlock;
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSModalResponseCancel, NSModalResponseOK, NSSavePanel, NSWindow};
    use objc2_foundation::{NSArray, NSString};

    let main = MainThreadMarker::new().ok_or("The save panel must run on the main thread.")?;
    let owner = window.ns_window().map_err(|error| error.to_string())?;
    // Tauri keeps the native Settings window alive on this thread.
    let owner = unsafe { owner.cast::<NSWindow>().as_ref() }
        .ok_or("The Settings window is unavailable.")?;
    let panel = NSSavePanel::savePanel(main);
    panel.setMessage(Some(&NSString::from_str(title)));
    panel.setNameFieldStringValue(&NSString::from_str(CARD_FILENAME));
    panel.setCanCreateDirectories(true);
    // Catz supports macOS 10.15, which uses file extensions to configure the panel.
    #[allow(deprecated)]
    panel.setAllowedFileTypes(Some(&NSArray::from_retained_slice(&[NSString::from_str(
        "png",
    )])));

    let selection = panel.clone();
    let completion = RcBlock::new(move |response| {
        let result = if response == NSModalResponseOK {
            selection
                .URL()
                .filter(|url| url.isFileURL())
                .map(|url| {
                    // The URL owns the file system representation until it is copied.
                    let path = unsafe { CStr::from_ptr(url.fileSystemRepresentation().as_ptr()) };
                    Some(PathBuf::from(OsStr::from_bytes(path.to_bytes())))
                })
                .ok_or_else(|| "The save dialog did not return a local file.".into())
        } else if response == NSModalResponseCancel {
            Ok(None)
        } else {
            Err("The save dialog ended without a result.".into())
        };
        let _ = sender.try_send(result);
    });
    panel.beginSheetModalForWindow_completionHandler(owner, &completion);
    Ok(())
}

#[cfg(not(any(windows, target_os = "macos")))]
async fn gtk_save_dialog(window: &WebviewWindow, title: &str) -> Result<Option<PathBuf>, String> {
    use gtk::prelude::*;

    let parent = window.gtk_window().map_err(|error| error.to_string())?;
    let dialog = gtk::FileChooserNative::new(
        Some(title),
        Some(&parent),
        gtk::FileChooserAction::Save,
        None,
        None,
    );
    dialog.set_modal(true);
    dialog.set_local_only(true);
    dialog.set_do_overwrite_confirmation(true);
    dialog.set_current_name(CARD_FILENAME);

    let png = gtk::FileFilter::new();
    png.set_name(Some("PNG"));
    png.add_mime_type("image/png");
    dialog.add_filter(png);

    if dialog.run_future().await == gtk::ResponseType::Accept {
        return dialog
            .filename()
            .map(Some)
            .ok_or_else(|| "The save dialog did not return a local file.".into());
    }
    Ok(None)
}

fn save_selected_card(path: Option<&Path>, png: &[u8]) -> Result<bool, String> {
    let Some(path) = path else {
        return Ok(false);
    };
    write_card(path, png)?;
    Ok(true)
}

#[cfg(not(all(target_os = "macos", feature = "mac-app-store")))]
fn write_card(path: &Path, png: &[u8]) -> Result<(), String> {
    atomicwrites::AtomicFile::new(path, atomicwrites::AllowOverwrite)
        .write(|file| file.write_all(png))
        .map_err(|error| error.to_string())
}

#[cfg(all(target_os = "macos", feature = "mac-app-store"))]
fn write_card(path: &Path, png: &[u8]) -> Result<(), String> {
    use std::ffi::CString;
    use std::fs::{self, OpenOptions};
    use std::io::ErrorKind;
    use std::os::unix::ffi::OsStrExt;
    use std::ptr::NonNull;

    use objc2::rc::autoreleasepool;
    use objc2_foundation::{
        NSData, NSDataWritingOptions, NSFileManager, NSFileManagerItemReplacementOptions,
        NSSearchPathDirectory, NSSearchPathDomainMask, NSString, NSURL,
    };

    match OpenOptions::new().write(true).create_new(true).open(path) {
        Ok(mut file) => {
            let result = file.write_all(png).and_then(|()| file.sync_all());
            drop(file);
            if result.is_err() {
                let _ = fs::remove_file(path);
            }
            return result.map_err(|error| error.to_string());
        }
        Err(error) if error.kind() == ErrorKind::AlreadyExists => {}
        Err(error) => return Err(error.to_string()),
    }
    if !path.is_file() {
        return Err("The selected destination is not a file.".into());
    }

    // The sandbox grants access to the selected file. Foundation chooses the
    // separate location we can use to stage a replacement on the same volume.
    autoreleasepool(|_| {
        let path = CString::new(path.as_os_str().as_bytes()).map_err(|error| error.to_string())?;
        // The C string stays alive while Foundation copies its bytes into the file URL.
        let destination = unsafe {
            NSURL::fileURLWithFileSystemRepresentation_isDirectory_relativeToURL(
                NonNull::new_unchecked(path.as_ptr().cast_mut()),
                false,
                None,
            )
        };
        let files = NSFileManager::defaultManager();
        let directory = files
            .URLForDirectory_inDomain_appropriateForURL_create_error(
                NSSearchPathDirectory::ItemReplacementDirectory,
                NSSearchPathDomainMask::UserDomainMask,
                Some(&destination),
                true,
            )
            .map_err(|error| error.to_string())?;
        let result = (|| {
            let replacement = directory
                .URLByAppendingPathComponent(&NSString::from_str(CARD_FILENAME))
                .ok_or("Could not stage the replacement card.")?;
            NSData::with_bytes(png)
                .writeToURL_options_error(&replacement, NSDataWritingOptions::empty())
                .map_err(|error| error.to_string())?;
            files
                .replaceItemAtURL_withItemAtURL_backupItemName_options_resultingItemURL_error(
                    &destination,
                    &replacement,
                    None,
                    NSFileManagerItemReplacementOptions::empty(),
                    None,
                )
                .map_err(|error| error.to_string())
        })();
        let _ = files.removeItemAtURL_error(&directory);
        result
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::fs;

    fn png(width: u32, height: u32) -> Vec<u8> {
        let mut bytes = Vec::new();
        let mut encoder = png::Encoder::new(&mut bytes, width, height);
        encoder.set_color(png::ColorType::Rgb);
        encoder
            .write_header()
            .unwrap()
            .write_image_data(&[97, 139, 78].repeat((width * height) as usize))
            .unwrap();
        bytes
    }

    #[test]
    fn workshop_requires_settings_and_an_enabled_theme() {
        assert!(check_workshop_source("settings", true).is_ok());
        assert!(check_workshop_source("settings", false).is_err());
        assert!(check_workshop_source("main", true).is_err());
        assert!(check_workshop_source("tray-menu", true).is_err());
    }

    #[test]
    fn card_payload_must_be_an_array_of_bytes() {
        assert_eq!(
            card_bytes(&json!({ "png": [0, 137, 255] })).unwrap(),
            [0, 137, 255]
        );
        for invalid in [
            json!({}),
            json!({ "png": [] }),
            json!({ "png": "image/png" }),
            json!({ "png": [256] }),
            json!({ "png": [-1] }),
            json!({ "png": [1.5] }),
        ] {
            assert!(card_bytes(&invalid).is_err(), "{invalid}");
        }
    }

    #[test]
    fn validates_the_whole_png() {
        let valid = png(1200, 800);
        assert!(validate_card(&valid).is_ok());
        assert!(validate_card(b"\x89PNG\r\n\x1a\n").is_err());
        assert!(validate_card(&valid[..valid.len() - 12]).is_err());

        let mut corrupt = valid.clone();
        let idat = corrupt
            .windows(4)
            .position(|chunk| chunk == b"IDAT")
            .unwrap();
        corrupt[idat + 4] ^= 1;
        assert!(validate_card(&corrupt).is_err());

        let mut trailing = valid;
        trailing.push(0);
        assert!(validate_card(&trailing).is_err());
    }

    #[test]
    fn rejects_pngs_above_the_byte_or_dimension_bounds() {
        assert!(validate_card(&vec![0; 8 * 1024 * 1024 + 1]).is_err());
        assert!(validate_card(&png(2049, 1)).is_err());
        assert!(validate_card(&png(1, 2049)).is_err());
    }

    #[test]
    fn saves_the_exact_png_at_the_selected_path() {
        let directory = tempfile::tempdir().unwrap();
        let selected = directory.path().join("My Christmas Card.png");
        let contents = png(1200, 800);
        assert!(save_selected_card(Some(&selected), &contents).unwrap());
        assert_eq!(fs::read(&selected).unwrap(), contents);
        let replacement = png(2, 1);
        assert!(save_selected_card(Some(&selected), &replacement).unwrap());
        assert_eq!(fs::read(&selected).unwrap(), replacement);
        assert_eq!(fs::read_dir(directory.path()).unwrap().count(), 1);
    }

    #[test]
    fn canceled_selection_returns_false() {
        assert!(!save_selected_card(None, &png(1, 1)).unwrap());
    }

    #[test]
    fn unavailable_destination_reports_an_error() {
        let directory = tempfile::tempdir().unwrap();
        let selected = directory.path().join("missing").join("card.png");
        assert!(save_selected_card(Some(&selected), &png(1, 1)).is_err());
        assert_eq!(fs::read_dir(directory.path()).unwrap().count(), 0);
    }
}
