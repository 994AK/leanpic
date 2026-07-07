mod codecs;
mod commands;
mod core;
mod error;

pub fn run() {
    tauri::Builder::default()
        .manage(commands::PreviewRegistry::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            commands::scan_paths,
            commands::compress_images,
            commands::preview_asset,
            commands::load_report
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
