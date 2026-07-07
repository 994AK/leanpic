use std::collections::HashSet;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

use image::imageops::FilterType;
use image::GenericImageView;
use rayon::prelude::*;
use tempfile::NamedTempFile;

use super::job_queue::default_concurrency;
use super::metrics::{savings, totals_with_elapsed};
use super::presets::PresetSettings;
use super::scanner::{collect_input_files, ensure_safe_relative_path};
use super::types::{
    CompressPreset, CompressReport, CompressRequest, CompressResult, ImageFormat, InputFile,
    ProgressPayload,
};
use crate::codecs;
use crate::error::{AppError, AppResult};

pub fn compress_batch<F>(request: CompressRequest, progress: F) -> AppResult<CompressReport>
where
    F: Fn(ProgressPayload) + Sync,
{
    let files = collect_input_files(&request.input_paths)?;
    let output_root = resolve_output_root(&request, &files)?;
    fs::create_dir_all(&output_root)?;
    let output_root = output_root.canonicalize()?;

    let max_image_pixels = files
        .iter()
        .filter_map(|file| imagesize::size(&file.path).ok())
        .map(|size| size.width as u64 * size.height as u64)
        .max()
        .unwrap_or(0);
    let concurrency = default_concurrency(files.len(), max_image_pixels);
    let counter = AtomicUsize::new(0);
    let total = files.len();
    let settings = PresetSettings::for_preset(request.preset);
    let work_items = plan_work_items(files, &request, &output_root)?;
    let pool = rayon::ThreadPoolBuilder::new()
        .num_threads(concurrency)
        .build()
        .map_err(|error| AppError::Compression(error.to_string()))?;

    let started = Instant::now();
    let results = pool.install(|| {
        work_items
            .par_iter()
            .map(|item| {
                let result = match &item.output_path {
                    Ok(output_path) => compress_one(item, &request, &settings, output_path)
                        .unwrap_or_else(|error| failed_result(&item.file, &error.to_string())),
                    Err(error) => failed_result(&item.file, error),
                };
                let completed = counter.fetch_add(1, Ordering::SeqCst) + 1;
                progress(ProgressPayload {
                    completed,
                    total,
                    result: result.clone(),
                });
                result
            })
            .collect::<Vec<_>>()
    });

    let report_path = output_root.join("report.json");
    let report = CompressReport {
        output_dir: output_root.to_string_lossy().to_string(),
        report_path: report_path.to_string_lossy().to_string(),
        totals: totals_with_elapsed(&results, started.elapsed().as_millis()),
        results,
    };

    let report_json = serde_json::to_vec_pretty(&report)?;
    write_atomically(&output_root, &report_path, &report_json, true)?;

    Ok(report)
}

#[derive(Debug, Clone)]
struct WorkItem {
    file: InputFile,
    target_format: ImageFormat,
    output_path: Result<PathBuf, String>,
}

fn plan_work_items(
    files: Vec<InputFile>,
    request: &CompressRequest,
    output_root: &Path,
) -> AppResult<Vec<WorkItem>> {
    let mut reserved = HashSet::new();

    files
        .into_iter()
        .map(|file| {
            let target_format = request.output_format.resolve(file.format);
            let output_path =
                final_output_path(&file, request, output_root, target_format, &mut reserved)
                    .map_err(|error| error.to_string());

            Ok(WorkItem {
                file,
                target_format,
                output_path,
            })
        })
        .collect()
}

fn compress_one(
    item: &WorkItem,
    request: &CompressRequest,
    settings: &PresetSettings,
    final_path: &Path,
) -> AppResult<CompressResult> {
    let file = &item.file;
    ensure_safe_relative_path(&file.relative_path)?;
    let started = Instant::now();
    let metadata = fs::metadata(&file.path)?;
    let input_bytes = metadata.len();
    let target_format = item.target_format;
    let (source_width, source_height) = imagesize::size(&file.path)
        .map(|size| (size.width as u32, size.height as u32))
        .unwrap_or((0, 0));

    if let Some(reason) = unsupported_reason(request, target_format) {
        return Ok(skipped_unsupported_result(
            file,
            target_format,
            input_bytes,
            source_width,
            source_height,
            started.elapsed().as_millis(),
            reason,
        ));
    }

    let mut image = image::open(&file.path)?;
    image = apply_crop(image, request)?;
    image = apply_resize(image, request, settings);
    let (output_width, output_height) = image.dimensions();

    let encoded = codecs::encode_image(&image, target_format, settings, request.keep_metadata)?;
    let output_bytes = encoded.len() as u64;
    let (saved_bytes, saved_percent) = savings(input_bytes, output_bytes);
    let elapsed_ms = started.elapsed().as_millis();

    if output_bytes >= input_bytes && !request.allow_larger {
        return Ok(CompressResult {
            input_path: file.path.to_string_lossy().to_string(),
            output_path: None,
            relative_path: file.relative_path.to_string_lossy().to_string(),
            input_bytes,
            output_bytes: input_bytes,
            saved_bytes: 0,
            saved_percent: 0.0,
            width: source_width,
            height: source_height,
            output_width,
            output_height,
            input_format: file.format.to_string(),
            output_format: target_format.to_string(),
            elapsed_ms,
            status: "skipped_larger".into(),
            error: Some("compressed output was not smaller than input".into()),
        });
    }

    let parent = final_path
        .parent()
        .ok_or_else(|| AppError::InvalidPath("output file has no parent".into()))?;
    write_atomically(parent, final_path, &encoded, request.overwrite)?;

    Ok(CompressResult {
        input_path: file.path.to_string_lossy().to_string(),
        output_path: Some(final_path.to_string_lossy().to_string()),
        relative_path: file.relative_path.to_string_lossy().to_string(),
        input_bytes,
        output_bytes,
        saved_bytes,
        saved_percent,
        width: source_width,
        height: source_height,
        output_width,
        output_height,
        input_format: file.format.to_string(),
        output_format: target_format.to_string(),
        elapsed_ms,
        status: "success".into(),
        error: None,
    })
}

fn unsupported_reason(
    request: &CompressRequest,
    target_format: ImageFormat,
) -> Option<&'static str> {
    if request.preset == CompressPreset::Lossless
        && matches!(target_format, ImageFormat::Jpg | ImageFormat::Avif)
    {
        Some("lossless preset is not supported for this target format in the MVP encoder")
    } else {
        None
    }
}

fn apply_crop(
    image: image::DynamicImage,
    request: &CompressRequest,
) -> AppResult<image::DynamicImage> {
    let Some(crop) = &request.crop else {
        return Ok(image);
    };
    let (width, height) = image.dimensions();
    if crop.width == 0
        || crop.height == 0
        || crop.x >= width
        || crop.y >= height
        || crop.x.saturating_add(crop.width) > width
        || crop.y.saturating_add(crop.height) > height
    {
        return Err(AppError::InvalidPath(format!(
            "crop rectangle {}x{} at {},{} is outside image {}x{}",
            crop.width, crop.height, crop.x, crop.y, width, height
        )));
    }

    Ok(image.crop_imm(crop.x, crop.y, crop.width, crop.height))
}

fn apply_resize(
    image: image::DynamicImage,
    request: &CompressRequest,
    settings: &PresetSettings,
) -> image::DynamicImage {
    let (width, height) = image.dimensions();
    let mut max_width = request.max_width;
    let mut max_height = request.max_height;

    if max_width.is_none() && max_height.is_none() {
        if let Some(edge) = settings.default_max_long_edge {
            if width >= height {
                max_width = Some(edge);
            } else {
                max_height = Some(edge);
            }
        }
    }

    let scale_x = max_width.map(|value| value as f64 / width as f64);
    let scale_y = max_height.map(|value| value as f64 / height as f64);
    let scale = match (scale_x, scale_y) {
        (Some(x), Some(y)) => x.min(y),
        (Some(x), None) => x,
        (None, Some(y)) => y,
        (None, None) => 1.0,
    };

    if scale >= 1.0 {
        return image;
    }

    let next_width = ((width as f64 * scale).round() as u32).max(1);
    let next_height = ((height as f64 * scale).round() as u32).max(1);
    image.resize(next_width, next_height, FilterType::Lanczos3)
}

fn resolve_output_root(request: &CompressRequest, files: &[InputFile]) -> AppResult<PathBuf> {
    if let Some(output_dir) = request
        .output_dir
        .as_ref()
        .filter(|value| !value.is_empty())
    {
        return Ok(PathBuf::from(output_dir));
    }

    let first_parent = files
        .first()
        .and_then(|file| file.path.parent())
        .ok_or_else(|| AppError::InvalidPath("no input files to derive output folder".into()))?;
    Ok(first_parent.join("compressed"))
}

fn final_output_path(
    file: &InputFile,
    request: &CompressRequest,
    output_root: &Path,
    format: ImageFormat,
    reserved: &mut HashSet<PathBuf>,
) -> AppResult<PathBuf> {
    let relative = if request.preserve_structure {
        file.relative_path.clone()
    } else {
        file.path
            .file_name()
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("image"))
    };
    ensure_safe_relative_path(&relative)?;

    let mut final_path = output_root.join(relative);
    final_path.set_extension(format.extension());
    final_path = canonicalize_output_candidate(&final_path, output_root)?;

    if !request.overwrite && (final_path.exists() || reserved.contains(&final_path)) {
        final_path = next_available_path(&final_path, reserved);
    }

    if final_path.exists() {
        let final_canonical = final_path.canonicalize()?;
        let input_canonical = file.path.canonicalize()?;
        if final_canonical == input_canonical {
            return Err(AppError::OriginalOverwrite(final_path));
        }
    }

    if final_path == file.path {
        return Err(AppError::OriginalOverwrite(final_path));
    }

    if !reserved.insert(final_path.clone()) {
        return Err(AppError::InvalidPath(format!(
            "duplicate output path: {}",
            final_path.to_string_lossy()
        )));
    }

    Ok(final_path)
}

fn canonicalize_output_candidate(path: &Path, output_root: &Path) -> AppResult<PathBuf> {
    let parent = path
        .parent()
        .ok_or_else(|| AppError::InvalidPath("output file has no parent".into()))?;
    fs::create_dir_all(parent)?;
    let parent = parent.canonicalize()?;
    if !parent.starts_with(output_root) {
        return Err(AppError::InvalidPath(format!(
            "output path escapes output directory: {}",
            path.to_string_lossy()
        )));
    }
    let file_name = path
        .file_name()
        .ok_or_else(|| AppError::InvalidPath("output file has no name".into()))?;
    Ok(parent.join(file_name))
}

fn next_available_path(path: &Path, reserved: &HashSet<PathBuf>) -> PathBuf {
    let parent = path.parent().unwrap_or_else(|| Path::new(""));
    let stem = path
        .file_stem()
        .and_then(|stem| stem.to_str())
        .unwrap_or("image");
    let extension = path.extension().and_then(|ext| ext.to_str()).unwrap_or("");

    for index in 1..10_000 {
        let name = if extension.is_empty() {
            format!("{stem}-{index}")
        } else {
            format!("{stem}-{index}.{extension}")
        };
        let candidate = parent.join(name);
        if !candidate.exists() && !reserved.contains(&candidate) {
            return candidate;
        }
    }

    path.to_path_buf()
}

fn write_atomically(
    parent: &Path,
    final_path: &Path,
    bytes: &[u8],
    overwrite: bool,
) -> AppResult<()> {
    let mut temp = NamedTempFile::new_in(parent)?;
    temp.write_all(bytes)?;
    temp.flush()?;

    if overwrite {
        temp.into_temp_path()
            .persist(final_path)
            .map_err(|error| AppError::Io(error.error))?;
    } else {
        temp.into_temp_path()
            .persist_noclobber(final_path)
            .map_err(|error| AppError::Io(error.error))?;
    }

    Ok(())
}

fn failed_result(file: &InputFile, error: &str) -> CompressResult {
    let input_bytes = fs::metadata(&file.path)
        .map(|metadata| metadata.len())
        .unwrap_or(0);
    let (width, height) = imagesize::size(&file.path)
        .map(|size| (size.width as u32, size.height as u32))
        .unwrap_or((0, 0));

    CompressResult {
        input_path: file.path.to_string_lossy().to_string(),
        output_path: None,
        relative_path: file.relative_path.to_string_lossy().to_string(),
        input_bytes,
        output_bytes: input_bytes,
        saved_bytes: 0,
        saved_percent: 0.0,
        width,
        height,
        output_width: 0,
        output_height: 0,
        input_format: file.format.to_string(),
        output_format: file.format.to_string(),
        elapsed_ms: 0,
        status: "failed".into(),
        error: Some(error.into()),
    }
}

fn skipped_unsupported_result(
    file: &InputFile,
    target_format: ImageFormat,
    input_bytes: u64,
    width: u32,
    height: u32,
    elapsed_ms: u128,
    reason: &str,
) -> CompressResult {
    CompressResult {
        input_path: file.path.to_string_lossy().to_string(),
        output_path: None,
        relative_path: file.relative_path.to_string_lossy().to_string(),
        input_bytes,
        output_bytes: input_bytes,
        saved_bytes: 0,
        saved_percent: 0.0,
        width,
        height,
        output_width: width,
        output_height: height,
        input_format: file.format.to_string(),
        output_format: target_format.to_string(),
        elapsed_ms,
        status: "skipped_unsupported".into(),
        error: Some(reason.into()),
    }
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use image::{ImageBuffer, Rgb, Rgba};
    use tempfile::tempdir;

    use super::*;
    use crate::core::types::{CompressPreset, CropRect, OutputFormat};

    fn request(path: &Path, output_dir: &Path) -> CompressRequest {
        CompressRequest {
            input_paths: vec![path.to_string_lossy().to_string()],
            output_dir: Some(output_dir.to_string_lossy().to_string()),
            preset: CompressPreset::Recommended,
            output_format: OutputFormat::Png,
            overwrite: false,
            allow_larger: true,
            keep_metadata: false,
            keep_icc_profile: false,
            preserve_structure: true,
            max_width: None,
            max_height: None,
            crop: None,
        }
    }

    fn write_png(path: &Path, width: u32, height: u32) {
        let image =
            ImageBuffer::<Rgba<u8>, Vec<u8>>::from_pixel(width, height, Rgba([10, 20, 30, 255]));
        image.save(path).unwrap();
    }

    fn write_jpg(path: &Path, width: u32, height: u32) {
        let image = ImageBuffer::<Rgb<u8>, Vec<u8>>::from_pixel(width, height, Rgb([10, 20, 30]));
        image.save(path).unwrap();
    }

    #[test]
    fn compresses_and_writes_report() {
        let dir = tempdir().unwrap();
        let input = dir.path().join("a.png");
        let output = dir.path().join("out");
        write_png(&input, 20, 10);

        let seen = Arc::new(Mutex::new(0usize));
        let seen_progress = seen.clone();
        let report = compress_batch(request(&input, &output), move |_| {
            *seen_progress.lock().unwrap() += 1;
        })
        .unwrap();

        assert_eq!(*seen.lock().unwrap(), 1);
        assert_eq!(report.results.len(), 1);
        assert_eq!(report.results[0].status, "success");
        assert!(Path::new(&report.report_path).exists());
    }

    #[test]
    fn skips_larger_output_when_not_allowed() {
        let dir = tempdir().unwrap();
        let input = dir.path().join("tiny.png");
        let output = dir.path().join("out");
        write_png(&input, 1, 1);

        let mut req = request(&input, &output);
        req.output_format = OutputFormat::Jpg;
        req.allow_larger = false;

        let report = compress_batch(req, |_| {}).unwrap();
        assert_eq!(report.results[0].status, "skipped_larger");
        assert!(report.results[0].output_path.is_none());
    }

    #[test]
    fn applies_crop_before_resize() {
        let dir = tempdir().unwrap();
        let input = dir.path().join("crop.png");
        let output = dir.path().join("out");
        write_png(&input, 100, 50);

        let mut req = request(&input, &output);
        req.crop = Some(CropRect {
            x: 10,
            y: 10,
            width: 40,
            height: 20,
        });
        req.max_width = Some(20);

        let report = compress_batch(req, |_| {}).unwrap();
        assert_eq!(report.results[0].output_width, 20);
        assert_eq!(report.results[0].output_height, 10);
    }

    #[test]
    fn refuses_to_overwrite_original_even_when_overwrite_is_requested() {
        let dir = tempdir().unwrap();
        let input = dir.path().join("same.png");
        write_png(&input, 20, 10);

        let mut req = request(&input, dir.path());
        req.overwrite = true;

        let report = compress_batch(req, |_| {}).unwrap();
        assert_eq!(report.results[0].status, "failed");
        assert!(report.results[0]
            .error
            .as_deref()
            .unwrap_or_default()
            .contains("overwrite the original file"));
    }

    #[test]
    fn lossless_jpeg_is_reported_as_unsupported() {
        let dir = tempdir().unwrap();
        let input = dir.path().join("photo.jpg");
        let output = dir.path().join("out");
        write_jpg(&input, 20, 10);

        let mut req = request(&input, &output);
        req.preset = CompressPreset::Lossless;
        req.output_format = OutputFormat::Original;

        let report = compress_batch(req, |_| {}).unwrap();
        assert_eq!(report.results[0].status, "skipped_unsupported");
        assert!(report.results[0].output_path.is_none());
        assert_eq!(report.totals.skipped_count, 1);
    }

    #[test]
    fn keeps_going_when_one_image_fails() {
        let dir = tempdir().unwrap();
        let good = dir.path().join("good.png");
        let bad = dir.path().join("bad.png");
        let output = dir.path().join("out");
        write_png(&good, 20, 10);
        fs::write(&bad, "not an image").unwrap();

        let mut req = request(&good, &output);
        req.input_paths = vec![
            good.to_string_lossy().to_string(),
            bad.to_string_lossy().to_string(),
        ];

        let seen = Arc::new(Mutex::new(0usize));
        let seen_progress = seen.clone();
        let report = compress_batch(req, move |_| {
            *seen_progress.lock().unwrap() += 1;
        })
        .unwrap();

        assert_eq!(*seen.lock().unwrap(), 2);
        assert_eq!(report.totals.processed_count, 2);
        assert_eq!(report.totals.success_count, 1);
        assert_eq!(report.totals.failed_count, 1);
        let persisted = fs::read(&report.report_path).unwrap();
        let persisted = serde_json::from_slice::<CompressReport>(&persisted).unwrap();
        assert_eq!(persisted.totals.processed_count, 2);
        assert_eq!(persisted.totals.failed_count, 1);
    }

    #[test]
    fn default_output_goes_to_sibling_compressed_folder() {
        let dir = tempdir().unwrap();
        let input = dir.path().join("a.png");
        write_png(&input, 20, 10);

        let mut req = request(&input, dir.path());
        req.output_dir = None;

        let report = compress_batch(req, |_| {}).unwrap();
        let output_path = Path::new(report.results[0].output_path.as_ref().unwrap());
        let expected_output_dir = dir.path().join("compressed").canonicalize().unwrap();
        assert!(output_path.starts_with(&expected_output_dir));
        assert!(Path::new(&report.report_path).starts_with(&expected_output_dir));
        assert!(input.exists());
    }

    #[test]
    fn gives_duplicate_flat_output_names_unique_paths() {
        let dir = tempdir().unwrap();
        let left = dir.path().join("left");
        let right = dir.path().join("right");
        let output = dir.path().join("out");
        fs::create_dir_all(&left).unwrap();
        fs::create_dir_all(&right).unwrap();
        let left_image = left.join("same.png");
        let right_image = right.join("same.png");
        write_png(&left_image, 20, 10);
        write_png(&right_image, 20, 10);

        let mut req = request(&left_image, &output);
        req.input_paths = vec![
            left_image.to_string_lossy().to_string(),
            right_image.to_string_lossy().to_string(),
        ];
        req.preserve_structure = false;

        let report = compress_batch(req, |_| {}).unwrap();
        assert_eq!(report.totals.success_count, 2);
        let first = report.results[0].output_path.as_ref().unwrap();
        let second = report.results[1].output_path.as_ref().unwrap();
        assert_ne!(first, second);
        assert!(Path::new(first).exists());
        assert!(Path::new(second).exists());
    }

    #[cfg(unix)]
    #[test]
    fn rejects_output_subdirectory_symlink_escape() {
        let dir = tempdir().unwrap();
        let input_root = dir.path().join("input");
        let input_nested = input_root.join("nested");
        let output = dir.path().join("out");
        let external = dir.path().join("external");
        fs::create_dir_all(&input_nested).unwrap();
        fs::create_dir_all(&output).unwrap();
        fs::create_dir_all(&external).unwrap();
        write_png(&input_nested.join("a.png"), 20, 10);
        std::os::unix::fs::symlink(&external, output.join("nested")).unwrap();

        let mut req = request(&input_root, &output);
        req.input_paths = vec![input_root.to_string_lossy().to_string()];

        let report = compress_batch(req, |_| {}).unwrap();
        assert_eq!(report.results[0].status, "failed");
        assert!(!external.join("a.png").exists());
    }

    #[cfg(unix)]
    #[test]
    fn report_write_replaces_symlink_without_truncating_target() {
        let dir = tempdir().unwrap();
        let input = dir.path().join("a.png");
        let output = dir.path().join("out");
        let victim = dir.path().join("victim.txt");
        write_png(&input, 20, 10);
        fs::create_dir_all(&output).unwrap();
        fs::write(&victim, "keep").unwrap();
        std::os::unix::fs::symlink(&victim, output.join("report.json")).unwrap();

        let report = compress_batch(request(&input, &output), |_| {}).unwrap();
        assert_eq!(fs::read_to_string(&victim).unwrap(), "keep");
        assert!(!fs::symlink_metadata(&report.report_path)
            .unwrap()
            .file_type()
            .is_symlink());
    }
}
