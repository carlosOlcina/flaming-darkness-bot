use crate::AssetError;
use image::{
    ImageEncoder, ImageFormat, ImageReader, Limits, RgbaImage,
    codecs::png::PngEncoder,
    imageops::{FilterType, replace, resize},
};
use sha2::{Digest, Sha256};
use std::io::Cursor;

const OUTPUT_SIZE: u32 = 128;
const MAX_DIMENSION: u32 = 1024;
const MAX_DECODE_BYTES: u64 = 32 * 1024 * 1024;

pub struct ProcessedAsset {
    pub bytes: Vec<u8>,
    pub sha256: String,
}

fn invalid_image() -> AssetError {
    AssetError::new("decode", "INVALID_IMAGE")
}

pub fn process_png(bytes: &[u8]) -> Result<ProcessedAsset, AssetError> {
    if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err(invalid_image());
    }
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_DIMENSION);
    limits.max_image_height = Some(MAX_DIMENSION);
    limits.max_alloc = Some(MAX_DECODE_BYTES);
    let mut reader = ImageReader::with_format(Cursor::new(bytes), ImageFormat::Png);
    reader.limits(limits);
    let original = reader
        .decode()
        .map_err(|error| {
            if matches!(error, image::ImageError::Limits(_)) {
                AssetError::new("decode", "IMAGE_TOO_LARGE")
            } else {
                invalid_image()
            }
        })?
        .into_rgba8();
    let (width, height) = original.dimensions();
    let longest = width.max(height);
    let scaled = if longest > OUTPUT_SIZE {
        let scale = |dimension: u32| ((dimension * OUTPUT_SIZE + longest / 2) / longest).max(1);
        resize(&original, scale(width), scale(height), FilterType::Lanczos3)
    } else {
        original
    };
    let mut canvas = RgbaImage::new(OUTPUT_SIZE, OUTPUT_SIZE);
    let (x, y) = (
        (OUTPUT_SIZE - scaled.width()) / 2,
        (OUTPUT_SIZE - scaled.height()) / 2,
    );
    replace(&mut canvas, &scaled, i64::from(x), i64::from(y));
    let mut bytes = Vec::new();
    PngEncoder::new(&mut bytes)
        .write_image(
            canvas.as_raw(),
            OUTPUT_SIZE,
            OUTPUT_SIZE,
            image::ExtendedColorType::Rgba8,
        )
        .map_err(|_| AssetError::new("decode", "PNG_ENCODE_ERROR"))?;
    let sha256 = format!("{:x}", Sha256::digest(&bytes));
    Ok(ProcessedAsset { bytes, sha256 })
}
