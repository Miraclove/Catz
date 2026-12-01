fn main() {
    // Rebuild the embedded Windows resources when only the app icon changes.
    println!("cargo:rerun-if-changed=icons/icon.ico");
    println!("cargo:rerun-if-env-changed=CATZ_DISTRIBUTION_CHANNEL");

    let target_os = std::env::var("CARGO_CFG_TARGET_OS").expect("Missing Cargo target OS");
    let requested = std::env::var_os("CATZ_DISTRIBUTION_CHANNEL");
    let channel = requested.as_deref().map_or("github", |value| {
        value.to_str().expect("Invalid CATZ_DISTRIBUTION_CHANNEL")
    });
    assert!(
        matches!(
            (target_os.as_str(), channel),
            (_, "github") | ("windows", "microsoft-store") | ("macos", "mac-app-store")
        ),
        "Unsupported Catz distribution channel {channel:?} for {target_os}",
    );
    println!("cargo:rustc-env=CATZ_DISTRIBUTION_CHANNEL={channel}");
    tauri_build::build()
}
