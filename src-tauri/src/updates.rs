use std::cmp::Ordering;
use std::fmt::Write as _;
use std::io::{self, Read, Write};
use std::path::Path;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use atomicwrites::{AllowOverwrite, AtomicFile};
use reqwest::blocking::{Client, Response};
use reqwest::{redirect, StatusCode, Url};
use semver::Version;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use crate::{distribution::Channel, platform, runtime::Runtime};

const RELEASE_API: &str = "https://api.github.com/repos/Miraclove/Catz/releases/latest";
const RELEASE_PAGE: &str = "https://github.com/Miraclove/Catz/releases";
const CHECKSUM_FILE: &str = "SHA256SUMS.txt";
const CHECK_COOLDOWN: Duration = Duration::from_secs(30);
const MAX_INSTALLER_BYTES: u64 = 256 * 1024 * 1024;

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum UpdateError {
    CheckFailed,
    DownloadFailed,
    VerificationFailed,
    SaveFailed,
    OpenFailed,
    Unavailable,
    Busy,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateOffer {
    version: String,
    installer_available: bool,
    restart_after_install: bool,
}

#[derive(Clone, Deserialize)]
struct Asset {
    name: String,
    state: String,
    size: u64,
    digest: Option<String>,
}

#[derive(Deserialize)]
struct GitHubRelease {
    tag_name: String,
    draft: bool,
    prerelease: bool,
    assets: Vec<Asset>,
}

#[derive(Clone)]
struct Release {
    version: Version,
    installer: Option<Asset>,
    checksums: bool,
}

impl Release {
    fn offer(&self) -> UpdateOffer {
        UpdateOffer {
            version: self.version.to_string(),
            installer_available: self.installer.is_some(),
            restart_after_install: self.installer.is_some() && platform::can_update_in_place(),
        }
    }

    fn asset_url(&self, name: &str) -> String {
        format!("{RELEASE_PAGE}/download/v{}/{name}", self.version)
    }
}

#[derive(Default)]
pub struct Updates {
    cached: Mutex<Option<(Instant, Option<Release>)>>,
    checking: Mutex<()>,
    installing: Mutex<bool>,
}

impl Updates {
    pub fn offer(&self) -> Option<UpdateOffer> {
        self.cached
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .as_ref()
            .and_then(|(_, release)| release.as_ref().map(Release::offer))
    }

    fn check(&self, current: &Version) -> Result<Option<Release>, UpdateError> {
        let _check = self.checking.lock().unwrap_or_else(|error| error.into_inner());
        if let Some((checked, release)) = self.cached.lock().unwrap_or_else(|error| error.into_inner()).as_ref() {
            if checked.elapsed() < CHECK_COOLDOWN {
                return Ok(release.clone());
            }
        }
        let fetched = fetch_release(current)?;
        *self.cached.lock().unwrap_or_else(|error| error.into_inner()) = Some((Instant::now(), fetched.clone()));
        Ok(fetched)
    }
}

fn trusted_redirect(url: &Url) -> bool {
    url.scheme() == "https"
        && url.port_or_known_default() == Some(443)
        && url.username().is_empty()
        && url.password().is_none()
        && matches!(
            url.host_str(),
            Some("github.com" | "release-assets.githubusercontent.com" | "objects.githubusercontent.com")
        )
}

fn github_client() -> Result<Client, reqwest::Error> {
    Client::builder()
        .user_agent(concat!("Catz/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(8))
        .redirect(redirect::Policy::custom(|attempt| {
            if attempt.previous().len() < 6 && trusted_redirect(attempt.url()) {
                attempt.follow()
            } else {
                attempt.error("Unexpected GitHub release redirect")
            }
        }))
        .build()
}

fn bounded_body(response: Response, max_bytes: u64) -> io::Result<Vec<u8>> {
    let mut body = Vec::new();
    response.take(max_bytes + 1).read_to_end(&mut body)?;
    if body.len() as u64 > max_bytes {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "Release metadata exceeds the size limit"));
    }
    Ok(body)
}

fn installer_filename(version: &Version) -> Option<String> {
    if cfg!(all(target_os = "windows", target_arch = "x86_64")) {
        Some(format!("Catz_{version}_x64-setup.exe"))
    } else if cfg!(target_os = "macos") {
        Some(format!("Catz_{version}_universal.dmg"))
    } else {
        None
    }
}

fn valid_sha256(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit())
}

fn digest_hex(bytes: &[u8]) -> String {
    let mut hex = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        let _ = write!(hex, "{byte:02x}");
    }
    hex
}

fn github_digest(asset: &Asset) -> Option<&str> {
    asset.digest.as_deref()?.strip_prefix("sha256:").filter(|value| valid_sha256(value))
}

fn update_from_release(
    published: GitHubRelease,
    current: &Version,
    filename: impl FnOnce(&Version) -> Option<String>,
) -> Option<Release> {
    let version = Version::parse(published.tag_name.strip_prefix('v')?).ok()?;
    if published.draft
        || published.prerelease
        || !version.pre.is_empty()
        || !version.build.is_empty()
        || version.cmp_precedence(current) != Ordering::Greater
    {
        return None;
    }
    let checksums = published.assets.iter().any(|asset| {
        asset.name == CHECKSUM_FILE && asset.state == "uploaded"
    });
    let installer = filename(&version).and_then(|name| {
        published.assets.into_iter().find(|asset| {
            asset.name == name
                && asset.state == "uploaded"
                && (1..=MAX_INSTALLER_BYTES).contains(&asset.size)
                && (github_digest(asset).is_some() || checksums)
        })
    });
    Some(Release { version, installer, checksums })
}

fn fetch_release(current: &Version) -> Result<Option<Release>, UpdateError> {
    let response = github_client()
        .and_then(|client| {
            client
                .get(RELEASE_API)
                .header("Accept", "application/vnd.github+json")
                .timeout(Duration::from_secs(15))
                .send()
        })
        .map_err(|_| UpdateError::CheckFailed)?;
    if response.status() == StatusCode::NOT_FOUND {
        return Ok(None);
    }
    let response = response.error_for_status().map_err(|_| UpdateError::CheckFailed)?;
    if response.url().as_str() != RELEASE_API {
        return Err(UpdateError::CheckFailed);
    }
    let bytes = bounded_body(response, 2 * 1024 * 1024).map_err(|_| UpdateError::CheckFailed)?;
    let release = serde_json::from_slice(&bytes).map_err(|_| UpdateError::CheckFailed)?;
    Ok(update_from_release(release, current, installer_filename))
}

fn checksum_for_file<'a>(checksums: &'a str, filename: &str) -> Option<&'a str> {
    checksums.lines().find_map(|line| {
        let mut fields = line.split_ascii_whitespace();
        let hash = fields.next()?;
        let name = fields.next()?;
        (name.strip_prefix('*').unwrap_or(name) == filename
            && fields.next().is_none()
            && valid_sha256(hash))
        .then_some(hash)
    })
}

fn asset_checksum(client: &Client, release: &Release, asset: &Asset) -> Result<String, UpdateError> {
    if let Some(digest) = github_digest(asset) {
        return Ok(digest.to_owned());
    }
    if !release.checksums {
        return Err(UpdateError::VerificationFailed);
    }
    let response = client
        .get(release.asset_url(CHECKSUM_FILE))
        .timeout(Duration::from_secs(20))
        .send()
        .and_then(Response::error_for_status)
        .map_err(|_| UpdateError::VerificationFailed)?;
    let bytes = bounded_body(response, 64 * 1024).map_err(|_| UpdateError::VerificationFailed)?;
    std::str::from_utf8(&bytes)
        .ok()
        .and_then(|body| checksum_for_file(body, &asset.name))
        .map(str::to_owned)
        .ok_or(UpdateError::VerificationFailed)
}

fn copy_verified(
    mut source: impl Read,
    target: &mut impl Write,
    size: u64,
    checksum: &str,
    mut progress: impl FnMut(u8),
) -> Result<(), UpdateError> {
    let mut hash = Sha256::new();
    let mut bytes = [0u8; 64 * 1024];
    let mut read = 0;
    let mut percent = 0;
    loop {
        let count = source.read(&mut bytes).map_err(|error| {
            eprintln!("Catz update response read failed ({:?})", error.kind());
            UpdateError::DownloadFailed
        })?;
        if count == 0 {
            break;
        }
        read += count as u64;
        if read > size {
            return Err(UpdateError::VerificationFailed);
        }
        hash.update(&bytes[..count]);
        target.write_all(&bytes[..count]).map_err(|error| {
            eprintln!("Catz update file write failed ({:?})", error.kind());
            UpdateError::DownloadFailed
        })?;
        let next = (read * 99 / size) as u8;
        if next != percent {
            percent = next;
            progress(percent);
        }
    }
    if read != size || !digest_hex(&hash.finalize()).eq_ignore_ascii_case(checksum) {
        return Err(UpdateError::VerificationFailed);
    }
    Ok(())
}

fn download(
    release: &Release,
    asset: &Asset,
    path: &Path,
    progress: impl FnMut(u8),
) -> Result<(), UpdateError> {
    let client = github_client().map_err(|_| UpdateError::DownloadFailed)?;
    let checksum = asset_checksum(&client, release, asset)?;
    let response = client
        .get(release.asset_url(&asset.name))
        .header("Accept", "application/octet-stream")
        .header("Cache-Control", "no-cache")
        .timeout(Duration::from_secs(300))
        .send()
        .and_then(Response::error_for_status)
        .map_err(|error| {
            eprintln!("Catz update download request failed: {}", error.without_url());
            UpdateError::DownloadFailed
        })?;
    AtomicFile::new(path, AllowOverwrite)
        .write(|file| copy_verified(response, file, asset.size, &checksum, progress))
        .map_err(|error| match error {
            atomicwrites::Error::User(error) => error,
            atomicwrites::Error::Internal(error) => {
                eprintln!(
                    "Catz update staging failed ({:?}, code {:?})",
                    error.kind(),
                    error.raw_os_error()
                );
                UpdateError::DownloadFailed
            }
        })
}

#[tauri::command]
pub async fn check_for_updates(app: AppHandle) -> Result<Option<UpdateOffer>, UpdateError> {
    if !Channel::current().uses_github_updates() {
        return Ok(None);
    }
    let updater = app.clone();
    let offer = tauri::async_runtime::spawn_blocking(move || {
        updater
            .state::<Updates>()
            .check(&updater.package_info().version)
            .map(|release| release.map(|release| release.offer()))
    })
    .await
    .map_err(|_| UpdateError::CheckFailed)??;
    let _ = app.emit_to("settings", "software-update", &offer);
    Ok(offer)
}

#[tauri::command]
pub async fn download_update(window: WebviewWindow, version: String) -> Result<bool, UpdateError> {
    if window.label() != "settings" || !Channel::current().uses_github_updates() {
        return Err(UpdateError::Unavailable);
    }
    let app = window.app_handle().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let updates = app.state::<Updates>();
        let mut installing = updates.installing.try_lock().map_err(|_| UpdateError::Busy)?;
        if *installing {
            return Err(UpdateError::Busy);
        }
        let release = updates
            .check(&app.package_info().version)?
            .filter(|release| release.version.to_string() == version)
            .ok_or(UpdateError::Unavailable)?;
        let asset = release.installer.as_ref().ok_or(UpdateError::Unavailable)?;
        let directory = app.path().app_cache_dir().map_err(|_| UpdateError::DownloadFailed)?.join("updates");
        std::fs::create_dir_all(&directory).map_err(|_| UpdateError::DownloadFailed)?;
        let path = directory.join(&asset.name);
        download(&release, asset, &path, |percent| {
            let _ = window.emit("update-progress", percent);
        })?;
        app.state::<Runtime>().flush_settings().map_err(|error| {
            eprintln!("failed to save settings before updating: {error}");
            UpdateError::SaveFailed
        })?;
        let restart = platform::can_update_in_place();
        let _ = window.emit("update-progress", 100u8);
        platform::open_update_installer(&path, restart).map_err(|_| UpdateError::OpenFailed)?;
        if restart {
            *installing = true;
            app.exit(0);
        }
        Ok(restart)
    })
    .await
    .map_err(|_| UpdateError::DownloadFailed)?
}

#[tauri::command]
pub fn open_update_release(app: AppHandle) -> Result<(), UpdateError> {
    if !Channel::current().uses_github_updates() {
        return Err(UpdateError::Unavailable);
    }
    let offer = app.state::<Updates>().offer();
    let url = offer.map_or_else(
        || format!("{RELEASE_PAGE}/latest"),
        |offer| format!("{RELEASE_PAGE}/tag/v{}", offer.version),
    );
    platform::open_external(url.as_ref()).map_err(|_| UpdateError::OpenFailed)
}

#[tauri::command]
pub async fn open_update_store(window: WebviewWindow) -> Result<(), UpdateError> {
    if window.label() != "settings" {
        return Err(UpdateError::Unavailable);
    }
    tauri::async_runtime::spawn_blocking(|| {
        let result = match Channel::current() {
            Channel::MicrosoftStore => {
                platform::open_external("ms-windows-store://downloadsandupdates".as_ref())
            }
            #[cfg(target_os = "macos")]
            Channel::MacAppStore => platform::open_app_store(),
            _ => return Err(UpdateError::Unavailable),
        };
        result.map_err(|_| UpdateError::OpenFailed)
    })
    .await
    .map_err(|_| UpdateError::OpenFailed)?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(tag: &str, digest: Option<&str>) -> GitHubRelease {
        GitHubRelease {
            tag_name: tag.into(),
            draft: false,
            prerelease: false,
            assets: vec![Asset {
                name: "Catz_0.3.10_x64-setup.exe".into(),
                state: "uploaded".into(),
                size: 10,
                digest: digest.map(str::to_owned),
            }],
        }
    }

    fn windows_file(version: &Version) -> Option<String> {
        Some(format!("Catz_{version}_x64-setup.exe"))
    }

    #[test]
    fn only_newer_stable_releases_produce_update_offers() {
        let current = Version::parse("0.3.9").unwrap();
        let digest = format!("sha256:{}", "a".repeat(64));
        let next = update_from_release(release("v0.3.10", Some(&digest)), &current, windows_file).unwrap();
        assert_eq!(next.offer().version, "0.3.10");
        assert!(next.offer().installer_available);
        for tag in ["v0.3.9", "v0.3.1", "v0.4.0-beta.1", "v0.3.10+build", "v0.3"] {
            assert!(update_from_release(release(tag, None), &current, windows_file).is_none());
        }
        let mut draft = release("v0.3.10", None);
        draft.draft = true;
        assert!(update_from_release(draft, &current, windows_file).is_none());
        let mut prerelease = release("v0.3.10", None);
        prerelease.prerelease = true;
        assert!(update_from_release(prerelease, &current, windows_file).is_none());
    }

    #[test]
    fn install_offers_require_uploaded_matching_assets_and_integrity_information() {
        let current = Version::parse("0.3.9").unwrap();
        let old_format = release("v0.3.10", None);
        assert!(!update_from_release(old_format, &current, windows_file).unwrap().offer().installer_available);

        let mut old_format = release("v0.3.10", None);
        old_format.assets.push(Asset {
            name: CHECKSUM_FILE.into(),
            state: "uploaded".into(),
            size: 120,
            digest: None,
        });
        assert!(update_from_release(old_format, &current, windows_file).unwrap().offer().installer_available);
        let digest = format!("sha256:{}", "a".repeat(64));
        let mut pending = release("v0.3.10", Some(&digest));
        pending.assets[0].state = "open".into();
        assert!(!update_from_release(pending, &current, windows_file).unwrap().offer().installer_available);
    }

    #[test]
    fn checksums_match_the_exact_filename_and_downloads_verify_size_and_content() {
        let data = b"Catz installer fixture";
        let hash = digest_hex(&Sha256::digest(data));
        let checksums = format!("{hash}  app.exe.old\n{hash} *app.exe\n");
        assert_eq!(checksum_for_file(&checksums, "app.exe"), Some(hash.as_str()));
        assert_eq!(checksum_for_file(&checksums, "app"), None);
        let mut output = Vec::new();
        copy_verified(&data[..], &mut output, data.len() as u64, &hash, |_| {}).unwrap();
        assert_eq!(output, data);
        assert_eq!(
            copy_verified(&data[..], &mut Vec::new(), data.len() as u64, &"0".repeat(64), |_| {}),
            Err(UpdateError::VerificationFailed),
        );
        for size in [data.len() as u64 - 1, data.len() as u64 + 1] {
            assert_eq!(
                copy_verified(&data[..], &mut Vec::new(), size, &hash, |_| {}),
                Err(UpdateError::VerificationFailed),
            );
        }
    }

    #[test]
    fn redirects_remain_on_github_over_https() {
        for url in [
            "https://release-assets.githubusercontent.com/github-production-release-asset/example",
            "https://github.com/Miraclove/Catz/releases/download/v0.3.1/Catz_0.3.1_x64-setup.exe",
        ] {
            assert!(trusted_redirect(&Url::parse(url).unwrap()));
        }
        for url in [
            "http://release-assets.githubusercontent.com/example",
            "https://github.com.example.net/",
            "https://github.com@unrelated.example/",
            "https://github.com:444/",
            "https://someone@github.com/",
        ] {
            assert!(!trusted_redirect(&Url::parse(url).unwrap()));
        }
    }

    #[test]
    #[ignore = "downloads the published installer from GitHub for verification"]
    fn verifies_a_published_github_installer() {
        let release = fetch_release(&Version::new(0, 0, 0)).unwrap().unwrap();
        let asset = release.installer.as_ref().expect("GitHub release includes the host installer");
        let directory = std::env::var_os("CATZ_UPDATE_SMOKE_DIR")
            .map(std::path::PathBuf::from)
            .unwrap_or_else(std::env::temp_dir);
        let path = directory.join(format!("catz-update-smoke-{:016x}.tmp", rand::random::<u64>()));
        let result = download(&release, asset, &path, |_| {});
        if path.exists() {
            std::fs::remove_file(&path).unwrap();
        }
        result.unwrap();
        println!("Verified {} from GitHub", asset.name);
    }
}
