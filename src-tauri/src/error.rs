use std::path::PathBuf;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("I/O failed: {0}")]
    Io(#[from] std::io::Error),

    #[error("image operation failed: {0}")]
    Image(#[from] image::ImageError),

    #[error("walkdir failed: {0}")]
    Walkdir(#[from] walkdir::Error),

    #[error("JSON failed: {0}")]
    Json(#[from] serde_json::Error),

    #[error("invalid path: {0}")]
    InvalidPath(String),

    #[error("path would overwrite the original file: {0}")]
    OriginalOverwrite(PathBuf),

    #[error("compression failed: {0}")]
    Compression(String),
}

pub type AppResult<T> = Result<T, AppError>;
