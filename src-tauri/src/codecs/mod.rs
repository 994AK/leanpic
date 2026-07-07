pub mod avif;
pub mod jpeg;
pub mod png;
pub mod webp;

use image::DynamicImage;

use crate::core::presets::PresetSettings;
use crate::core::types::ImageFormat;
use crate::error::AppResult;

pub fn encode_image(
    image: &DynamicImage,
    format: ImageFormat,
    settings: &PresetSettings,
    keep_metadata: bool,
) -> AppResult<Vec<u8>> {
    match format {
        ImageFormat::Jpg => jpeg::encode(image, settings),
        ImageFormat::Png => png::encode(image, settings, keep_metadata),
        ImageFormat::Webp => webp::encode(image, settings),
        ImageFormat::Avif => avif::encode(image, settings),
    }
}
