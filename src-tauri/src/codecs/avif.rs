use image::codecs::avif::AvifEncoder;
use image::{DynamicImage, ExtendedColorType, ImageEncoder};

use crate::core::presets::PresetSettings;
use crate::error::AppResult;

pub fn encode(image: &DynamicImage, settings: &PresetSettings) -> AppResult<Vec<u8>> {
    let rgba = image.to_rgba8();
    let mut bytes = Vec::new();
    let encoder =
        AvifEncoder::new_with_speed_quality(&mut bytes, settings.avif_speed, settings.avif_quality)
            .with_num_threads(Some(1));
    encoder.write_image(
        rgba.as_raw(),
        rgba.width(),
        rgba.height(),
        ExtendedColorType::Rgba8,
    )?;
    Ok(bytes)
}
