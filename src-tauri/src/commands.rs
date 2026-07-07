use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

use tauri::{Emitter, Manager};

use crate::core::pipeline;
use crate::core::scanner;
use crate::core::types::ImageFormat;
use crate::core::types::{CompressReport, CompressRequest, ImageItem, PreviewAsset};

#[derive(Default)]
pub struct PreviewRegistry {
    paths: Mutex<std::collections::HashSet<PathBuf>>,
}

impl PreviewRegistry {
    fn allow_path(&self, path: PathBuf) -> Result<(), String> {
        if ImageFormat::from_extension(path.extension().and_then(|ext| ext.to_str()).unwrap_or(""))
            .is_none()
        {
            return Err("preview path is not a supported image".into());
        }
        let canonical = path.canonicalize().map_err(|error| error.to_string())?;
        self.paths
            .lock()
            .map_err(|_| "preview registry lock failed".to_string())?
            .insert(canonical);
        Ok(())
    }

    fn allows(&self, path: &PathBuf) -> Result<bool, String> {
        Ok(self
            .paths
            .lock()
            .map_err(|_| "preview registry lock failed".to_string())?
            .contains(path))
    }
}

#[tauri::command]
pub async fn scan_paths(
    app: tauri::AppHandle,
    input_paths: Vec<String>,
) -> Result<Vec<ImageItem>, String> {
    let items = tauri::async_runtime::spawn_blocking(move || scanner::scan_paths(&input_paths))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())?;

    let registry = app.state::<PreviewRegistry>();
    for item in &items {
        if item.status == "ready" {
            registry.allow_path(PathBuf::from(&item.input_path))?;
        }
    }

    Ok(items)
}

#[tauri::command]
pub async fn compress_images(
    app: tauri::AppHandle,
    request: CompressRequest,
) -> Result<CompressReport, String> {
    tauri::async_runtime::spawn_blocking(move || {
        pipeline::compress_batch(request, |payload| {
            if let Some(path) = &payload.result.output_path {
                let _ = app
                    .state::<PreviewRegistry>()
                    .allow_path(PathBuf::from(path));
            }
            let _ = app.emit("compress-progress", payload);
        })
    })
    .await
    .map_err(|error| error.to_string())?
    .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn preview_asset(app: tauri::AppHandle, path: String) -> Result<PreviewAsset, String> {
    let canonical = PathBuf::from(path)
        .canonicalize()
        .map_err(|error| error.to_string())?;
    if !app.state::<PreviewRegistry>().allows(&canonical)? {
        return Err("preview path is not registered".into());
    }
    app.asset_protocol_scope()
        .allow_file(&canonical)
        .map_err(|error| error.to_string())?;
    let normalized = canonical.to_string_lossy().to_string();
    Ok(PreviewAsset {
        path: normalized,
        url: String::new(),
    })
}

#[tauri::command]
pub async fn load_report(path: String) -> Result<CompressReport, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let bytes = fs::read(path)?;
        let report = serde_json::from_slice::<CompressReport>(&bytes)?;
        Ok::<_, crate::error::AppError>(report)
    })
    .await
    .map_err(|error| error.to_string())?
    .map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use image::{ImageBuffer, Rgba};
    use tempfile::tempdir;

    use super::*;

    #[test]
    fn preview_registry_only_allows_registered_image_paths() {
        let dir = tempdir().unwrap();
        let image_path = dir.path().join("a.png");
        let text_path = dir.path().join("a.txt");
        let image = ImageBuffer::<Rgba<u8>, Vec<u8>>::from_pixel(4, 4, Rgba([10, 20, 30, 255]));
        image.save(&image_path).unwrap();
        fs::write(&text_path, "not an image").unwrap();

        let registry = PreviewRegistry::default();
        registry.allow_path(image_path.clone()).unwrap();
        assert!(registry
            .allows(&image_path.canonicalize().unwrap())
            .unwrap());
        assert!(!registry.allows(&text_path.canonicalize().unwrap()).unwrap());
        assert!(registry.allow_path(text_path).is_err());
    }
}
