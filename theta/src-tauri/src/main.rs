#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

fn main() {
  tauri::Builder::default()
    .plugin(tauri_plugin_store::Builder::default().build())
    .setup(|app| {
      let window = app.get_window("main").unwrap();
      // Allow the frontend to call OS dialogs, file system, keychain via invoke.
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      // Placeholder for future native commands (file save, keychain, etc.)
    ])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
