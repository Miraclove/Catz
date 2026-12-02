fn main() {
    // Rebuild the embedded Windows resources when only the app icon changes.
    println!("cargo:rerun-if-changed=icons/icon.ico");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos")
        && std::env::var_os("CARGO_FEATURE_MAC_APP_STORE").is_some()
    {
        println!("cargo:rerun-if-changed=src/native_canvas.m");
        cc::Build::new()
            .file("src/native_canvas.m")
            .flag("-fobjc-arc")
            .compile("catz_native_canvas");
        println!("cargo:rustc-link-lib=framework=QuartzCore");
    }
    tauri_build::build()
}
