fn main() {
    // Rebuild the embedded Windows resources when only the app icon changes.
    println!("cargo:rerun-if-changed=icons/icon.ico");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rerun-if-changed=src/permission_sound.m");
        let mut native = cc::Build::new();
        native.file("src/permission_sound.m").flag("-fobjc-arc");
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
