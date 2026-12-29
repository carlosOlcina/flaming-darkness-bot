use asset_importer::processing::process_png;
use image::{ImageEncoder, Rgba, RgbaImage, codecs::png::PngEncoder};

fn png(width: u32, height: u32, pixel: Rgba<u8>) -> Vec<u8> {
    let mut bytes = Vec::new();
    let image = RgbaImage::from_pixel(width, height, pixel);
    PngEncoder::new(&mut bytes)
        .write_image(
            image.as_raw(),
            width,
            height,
            image::ExtendedColorType::Rgba8,
        )
        .unwrap();
    bytes
}

#[test]
fn preserves_alpha_and_centers_without_cropping_or_upscaling() {
    let pixel = Rgba([255, 255, 255, 127]);
    let bytes = png(3, 5, pixel);
    let output = process_png(&bytes).unwrap();
    let decoded = image::load_from_memory(&output.bytes).unwrap().into_rgba8();
    assert_eq!(decoded.dimensions(), (128, 128));
    assert_eq!(*decoded.get_pixel(62, 61), pixel);
    assert_eq!(*decoded.get_pixel(64, 65), pixel);
    assert_eq!(*decoded.get_pixel(65, 65), Rgba([0, 0, 0, 0]));
    let same = process_png(&bytes).unwrap();
    assert_eq!(same.sha256, output.sha256);
    assert_eq!(same.bytes, output.bytes);
}

#[test]
fn scales_rectangle_and_preserves_opaque_white_pixels() {
    let pixel = Rgba([255, 255, 255, 255]);
    let output = process_png(&png(256, 128, pixel)).unwrap();
    let decoded = image::load_from_memory(&output.bytes).unwrap().into_rgba8();
    assert_eq!(*decoded.get_pixel(64, 31), Rgba([0, 0, 0, 0]));
    assert_eq!(*decoded.get_pixel(64, 32), pixel);
    assert_eq!(*decoded.get_pixel(127, 95), pixel);
    assert_eq!(*decoded.get_pixel(127, 96), Rgba([0, 0, 0, 0]));
}

#[test]
fn rejects_invalid_signature_corrupt_png_and_excess_dimensions() {
    assert_eq!(process_png(b"bad").err().unwrap().code, "INVALID_IMAGE");
    assert_eq!(
        process_png(b"\x89PNG\r\n\x1a\n").err().unwrap().code,
        "INVALID_IMAGE"
    );
    assert_eq!(
        process_png(&png(1025, 1, Rgba([1, 2, 3, 4])))
            .err()
            .unwrap()
            .code,
        "IMAGE_TOO_LARGE"
    );
}
