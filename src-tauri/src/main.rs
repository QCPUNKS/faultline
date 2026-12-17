#[tauri::command]
fn app_version_v1() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![app_version_v1])
        .run(tauri::generate_context!())
        .expect("desktop startup failed");
}
