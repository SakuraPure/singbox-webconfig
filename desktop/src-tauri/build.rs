fn main() {
    // tauri_build declares its own rerun inputs, which leaves the icons out:
    // without this, replacing icons/ keeps the old icon embedded in the exe.
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build()
}
