fn main() {
    // Rebuild the embedded Windows resources when only the app icon changes.
    println!("cargo:rerun-if-changed=icons/icon.ico");
    println!("cargo:rerun-if-env-changed=CATZ_DISTRIBUTION_CHANNEL");

    let target_os = std::env::var("CARGO_CFG_TARGET_OS").expect("Missing Cargo target OS");
    let requested = std::env::var_os("CATZ_DISTRIBUTION_CHANNEL");
    let default_channel = if std::env::var_os("CARGO_FEATURE_MAC_APP_STORE").is_some() {
        "mac-app-store"
    } else {
        "github"
    };
    let channel = requested.as_deref().map_or(default_channel, |value| {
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

    if target_os == "macos" {
        println!("cargo:rerun-if-changed=src/mac_permissions.m");
        let mut native = cc::Build::new();
        native.file("src/mac_permissions.m").flag("-fobjc-arc");
        if std::env::var_os("CARGO_FEATURE_MAC_APP_STORE").is_some() {
            println!("cargo:rerun-if-changed=src/native_canvas.m");
            native.file("src/native_canvas.m");
            println!("cargo:rustc-link-lib=framework=QuartzCore");
        }
        native.compile("catz_macos");
        println!("cargo:rustc-link-lib=framework=AppKit");
    }
    tauri_build::build()
}
