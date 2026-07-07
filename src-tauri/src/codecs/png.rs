use image::codecs::png::{CompressionType, FilterType, PngEncoder};
use image::{DynamicImage, ExtendedColorType, ImageEncoder};
use oxipng::{optimize_from_memory, Options, StripChunks};

use crate::core::presets::PresetSettings;
use crate::error::AppResult;

pub fn encode(
    image: &DynamicImage,
    settings: &PresetSettings,
    keep_metadata: bool,
) -> AppResult<Vec<u8>> {
    let rgba = image.to_rgba8();
    let mut bytes = Vec::new();
    let compression = match settings.png_preset {
        0..=2 => CompressionType::Fast,
        3..=5 => CompressionType::Best,
        _ => CompressionType::Default,
    };
    let encoder = PngEncoder::new_with_quality(&mut bytes, compression, FilterType::Adaptive);
    encoder.write_image(
        rgba.as_raw(),
        rgba.width(),
        rgba.height(),
        ExtendedColorType::Rgba8,
    )?;

    let mut options = Options::from_preset(settings.png_preset);
    options.strip = if keep_metadata {
        StripChunks::None
    } else {
        StripChunks::Safe
    };

    Ok(optimize_from_memory(&bytes, &options).unwrap_or(bytes))
}
