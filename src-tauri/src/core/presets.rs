use super::types::CompressPreset;

#[derive(Debug, Clone)]
pub struct PresetSettings {
    pub jpeg_quality: u8,
    pub png_preset: u8,
    pub avif_quality: u8,
    pub avif_speed: u8,
    pub default_max_long_edge: Option<u32>,
}

impl PresetSettings {
    pub fn for_preset(preset: CompressPreset) -> Self {
        match preset {
            CompressPreset::Lossless => Self {
                jpeg_quality: 95,
                png_preset: 3,
                avif_quality: 90,
                avif_speed: 8,
                default_max_long_edge: None,
            },
            CompressPreset::Recommended => Self {
                jpeg_quality: 82,
                png_preset: 4,
                avif_quality: 60,
                avif_speed: 7,
                default_max_long_edge: None,
            },
            CompressPreset::Extreme => Self {
                jpeg_quality: 68,
                png_preset: 5,
                avif_quality: 45,
                avif_speed: 8,
                default_max_long_edge: None,
            },
            CompressPreset::Web => Self {
                jpeg_quality: 78,
                png_preset: 4,
                avif_quality: 52,
                avif_speed: 8,
                default_max_long_edge: Some(1920),
            },
            CompressPreset::Social => Self {
                jpeg_quality: 86,
                png_preset: 3,
                avif_quality: 65,
                avif_speed: 8,
                default_max_long_edge: Some(2048),
            },
        }
    }
}
