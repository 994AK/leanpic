use image::codecs::webp::WebPEncoder;
use image::{DynamicImage, ExtendedColorType};

use crate::core::presets::PresetSettings;
use crate::error::AppResult;

pub fn encode(image: &DynamicImage, _settings: &PresetSettings) -> AppResult<Vec<u8>> {
    let rgba = image.to_rgba8();
    let mut bytes = Vec::new();
    let encoder = WebPEncoder::new_lossless(&mut bytes);
    encoder.encode(
        rgba.as_raw(),
        rgba.width(),
        rgba.height(),
        ExtendedColorType::Rgba8,
    )?;
    Ok(bytes)
}
