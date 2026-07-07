use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ImageFormat {
    Jpg,
    Png,
    Webp,
    Avif,
}

impl ImageFormat {
    pub fn extension(self) -> &'static str {
        match self {
            Self::Jpg => "jpg",
            Self::Png => "png",
            Self::Webp => "webp",
            Self::Avif => "avif",
        }
    }

    pub fn from_extension(ext: &str) -> Option<Self> {
        match ext.to_ascii_lowercase().as_str() {
            "jpg" | "jpeg" => Some(Self::Jpg),
            "png" => Some(Self::Png),
            "webp" => Some(Self::Webp),
            "avif" => Some(Self::Avif),
            _ => None,
        }
    }
}

impl std::fmt::Display for ImageFormat {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.extension())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CompressPreset {
    Lossless,
    Recommended,
    Extreme,
    Web,
    Social,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OutputFormat {
    Original,
    Jpg,
    Png,
    Webp,
    Avif,
}

impl OutputFormat {
    pub fn resolve(self, original: ImageFormat) -> ImageFormat {
        match self {
            Self::Original => original,
            Self::Jpg => ImageFormat::Jpg,
            Self::Png => ImageFormat::Png,
            Self::Webp => ImageFormat::Webp,
            Self::Avif => ImageFormat::Avif,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CropRect {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageItem {
    pub id: String,
    pub input_path: String,
    pub relative_path: String,
    pub input_bytes: u64,
    pub width: u32,
    pub height: u32,
    pub format: String,
    pub status: String,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompressRequest {
    pub input_paths: Vec<String>,
    pub output_dir: Option<String>,
    pub preset: CompressPreset,
    pub output_format: OutputFormat,
    pub overwrite: bool,
    pub allow_larger: bool,
    pub keep_metadata: bool,
    pub keep_icc_profile: bool,
    pub preserve_structure: bool,
    pub max_width: Option<u32>,
    pub max_height: Option<u32>,
    pub crop: Option<CropRect>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompressResult {
    pub input_path: String,
    pub output_path: Option<String>,
    pub relative_path: String,
    pub input_bytes: u64,
    pub output_bytes: u64,
    pub saved_bytes: i64,
    pub saved_percent: f32,
    pub width: u32,
    pub height: u32,
    pub output_width: u32,
    pub output_height: u32,
    pub input_format: String,
    pub output_format: String,
    pub elapsed_ms: u128,
    pub status: String,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ReportTotals {
    pub processed_count: usize,
    pub success_count: usize,
    pub skipped_count: usize,
    pub failed_count: usize,
    pub input_bytes: u64,
    pub output_bytes: u64,
    pub saved_bytes: i64,
    pub saved_percent: f32,
    pub elapsed_ms: u128,
    pub total_megapixels: f64,
    pub megapixels_per_second: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompressReport {
    pub output_dir: String,
    pub report_path: String,
    pub results: Vec<CompressResult>,
    pub totals: ReportTotals,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgressPayload {
    pub completed: usize,
    pub total: usize,
    pub result: CompressResult,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewAsset {
    pub path: String,
    pub url: String,
}

#[derive(Debug, Clone)]
pub struct InputFile {
    pub path: std::path::PathBuf,
    pub relative_path: std::path::PathBuf,
    pub format: ImageFormat,
}
