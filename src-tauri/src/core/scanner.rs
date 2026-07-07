use std::fs;
use std::path::{Path, PathBuf};

use walkdir::WalkDir;

use super::types::{ImageFormat, ImageItem, InputFile};
use crate::error::{AppError, AppResult};

pub fn scan_paths(input_paths: &[String]) -> AppResult<Vec<ImageItem>> {
    let files = collect_input_files(input_paths)?;
    Ok(files
        .into_iter()
        .map(|file| scan_file(&file))
        .collect::<Vec<_>>())
}

pub fn collect_input_files(input_paths: &[String]) -> AppResult<Vec<InputFile>> {
    let mut files = Vec::new();

    for raw_path in input_paths {
        let path = PathBuf::from(raw_path);
        if path.is_dir() {
            let root = path.canonicalize()?;
            for entry in WalkDir::new(&root).follow_links(false) {
                let entry = entry?;
                if !entry.file_type().is_file() {
                    continue;
                }
                push_if_supported(entry.path(), Some(&root), &mut files)?;
            }
        } else if path.is_file() {
            push_if_supported(&path, None, &mut files)?;
        }
    }

    files.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(files)
}

fn push_if_supported(
    path: &Path,
    root: Option<&Path>,
    files: &mut Vec<InputFile>,
) -> AppResult<()> {
    let Some(ext) = path.extension().and_then(|ext| ext.to_str()) else {
        return Ok(());
    };
    let Some(format) = ImageFormat::from_extension(ext) else {
        return Ok(());
    };
    let canonical = path.canonicalize()?;
    let relative_path = match root {
        Some(root) => canonical
            .strip_prefix(root)
            .map(Path::to_path_buf)
            .unwrap_or_else(|_| fallback_relative_path(&canonical)),
        None => fallback_relative_path(&canonical),
    };

    files.push(InputFile {
        path: canonical,
        relative_path,
        format,
    });
    Ok(())
}

fn fallback_relative_path(path: &Path) -> PathBuf {
    path.file_name()
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("image"))
}

fn scan_file(file: &InputFile) -> ImageItem {
    let input_path = file.path.to_string_lossy().to_string();
    let relative_path = file.relative_path.to_string_lossy().to_string();
    let input_bytes = fs::metadata(&file.path)
        .map(|metadata| metadata.len())
        .unwrap_or(0);

    match imagesize::size(&file.path) {
        Ok(size) => ImageItem {
            id: input_path.clone(),
            input_path,
            relative_path,
            input_bytes,
            width: size.width as u32,
            height: size.height as u32,
            format: file.format.to_string(),
            status: "ready".into(),
            error: None,
        },
        Err(error) => ImageItem {
            id: input_path.clone(),
            input_path,
            relative_path,
            input_bytes,
            width: 0,
            height: 0,
            format: file.format.to_string(),
            status: "error".into(),
            error: Some(error.to_string()),
        },
    }
}

pub fn ensure_safe_relative_path(relative_path: &Path) -> AppResult<()> {
    if relative_path.is_absolute()
        || relative_path
            .components()
            .any(|component| matches!(component, std::path::Component::ParentDir))
    {
        return Err(AppError::InvalidPath(format!(
            "unsafe relative path: {}",
            relative_path.to_string_lossy()
        )));
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use image::{ImageBuffer, Rgba};
    use tempfile::tempdir;

    use super::*;

    fn write_png(path: &Path) {
        let image = ImageBuffer::<Rgba<u8>, Vec<u8>>::from_pixel(8, 6, Rgba([10, 20, 30, 255]));
        image.save(path).unwrap();
    }

    #[test]
    fn scans_single_image() {
        let dir = tempdir().unwrap();
        let image_path = dir.path().join("a.png");
        write_png(&image_path);

        let items = scan_paths(&[image_path.to_string_lossy().to_string()]).unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].width, 8);
        assert_eq!(items[0].height, 6);
        assert_eq!(items[0].format, "png");
        assert_eq!(items[0].status, "ready");
    }

    #[test]
    fn scans_nested_folder_and_ignores_unsupported_files() {
        let dir = tempdir().unwrap();
        let nested = dir.path().join("nested");
        fs::create_dir(&nested).unwrap();
        write_png(&nested.join("a.png"));
        fs::write(nested.join("notes.txt"), "not an image").unwrap();

        let items = scan_paths(&[dir.path().to_string_lossy().to_string()]).unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].relative_path, "nested/a.png");
    }

    #[test]
    fn reports_invalid_image_like_file() {
        let dir = tempdir().unwrap();
        let image_path = dir.path().join("bad.png");
        fs::write(&image_path, "nope").unwrap();

        let items = scan_paths(&[image_path.to_string_lossy().to_string()]).unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].status, "error");
        assert!(items[0].error.is_some());
    }

    #[test]
    fn rejects_parent_dir_relative_paths() {
        assert!(ensure_safe_relative_path(Path::new("../x.png")).is_err());
        assert!(ensure_safe_relative_path(Path::new("ok/x.png")).is_ok());
    }
}
