use std::env;
use std::fs;
use std::path::Path;

fn main() {
    let manifest_dir = env::var("CARGO_MANIFEST_DIR").unwrap();
    let out_dir = env::var("OUT_DIR").unwrap();
    let config_path = Path::new(&manifest_dir).join("tauri.conf.json");
    let config = fs::read_to_string(&config_path).expect("tauri.conf.json not found");
    let dest = Path::new(&out_dir).join("context.json");
    fs::copy(&config_path, &dest).expect("failed to copy tauri.conf.json");
    println!("cargo:rustc-env=TAURI_CONTEXT={}", config);
    println!("cargo:rerun-if-changed=tauri.conf.json");
}
