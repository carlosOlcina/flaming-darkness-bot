use asset_importer::{
    AssetError,
    batch::import_batch,
    key::AssetKind,
    manifest::{AssetIdentity, Manifest},
    processing::{ProcessedAsset, process_png},
    source::Source,
    storage::{ObjectMetadata, Storage},
};
use image::{ImageEncoder, Rgba, RgbaImage, codecs::png::PngEncoder};
use std::{
    cell::{Cell, RefCell},
    collections::{HashMap, HashSet},
};

struct FakeSource {
    image: Vec<u8>,
    calls: Vec<String>,
    failures: HashMap<String, AssetError>,
}

impl Source for FakeSource {
    async fn fetch(&mut self, identity: &AssetIdentity) -> Result<Vec<u8>, AssetError> {
        self.calls.push(identity.unique_name.clone());
        if let Some(error) = self.failures.get(&identity.unique_name) {
            return Err(*error);
        }
        Ok(self.image.clone())
    }
}

fn png(pixel: [u8; 4]) -> Vec<u8> {
    let image = RgbaImage::from_pixel(1, 1, Rgba(pixel));
    let mut bytes = vec![];
    PngEncoder::new(&mut bytes)
        .write_image(image.as_raw(), 1, 1, image::ExtendedColorType::Rgba8)
        .unwrap();
    bytes
}

fn source() -> FakeSource {
    FakeSource {
        image: png([1, 2, 3, 4]),
        calls: vec![],
        failures: HashMap::new(),
    }
}

#[derive(Default)]
struct FakeStorage {
    objects: RefCell<HashMap<String, ObjectMetadata>>,
    writes: RefCell<Vec<String>>,
    fail_head: HashSet<String>,
    fail_put: HashSet<String>,
    unavailable: Cell<bool>,
}

impl Storage for FakeStorage {
    async fn verify_bucket(&self) -> Result<(), AssetError> {
        if self.unavailable.get() {
            Err(AssetError::new("storage", "BUCKET_UNAVAILABLE"))
        } else {
            Ok(())
        }
    }
    async fn head(&self, key: &str) -> Result<Option<ObjectMetadata>, AssetError> {
        if self.fail_head.contains(key) {
            return Err(AssetError::new("storage", "HEAD_FAILED"));
        }
        Ok(self.objects.borrow().get(key).cloned())
    }
    async fn put(&self, key: &str, asset: &ProcessedAsset) -> Result<(), AssetError> {
        self.writes.borrow_mut().push(key.to_owned());
        if self.fail_put.contains(key) {
            return Err(AssetError::new("storage", "PUT_FAILED"));
        }
        self.objects
            .borrow_mut()
            .insert(key.to_owned(), metadata(asset));
        Ok(())
    }
}

fn metadata(asset: &ProcessedAsset) -> ObjectMetadata {
    ObjectMetadata {
        length: Some(asset.bytes.len() as i64),
        content_type: Some("image/png".into()),
        sha256: Some(asset.sha256.clone()),
    }
}

fn manifest(items: &[&str], skills: &[&str]) -> Manifest {
    Manifest::from_bytes(
        &serde_json::to_vec(&serde_json::json!({
            "schemaVersion": 1, "catalogSource": "https://github.com/ao-data/ao-bin-dumps",
            "catalogRevision": "a".repeat(40), "items": items, "skills": skills
        }))
        .unwrap(),
    )
    .unwrap()
}

fn key(kind: AssetKind, id: &str) -> String {
    asset_importer::key::asset_key(kind, id).unwrap()
}

#[tokio::test]
async fn reexecution_skips_identical_and_updates_changed_without_removing_retired_assets() {
    let mut source = source();
    let storage = FakeStorage::default();
    let input = manifest(&["A", "B"], &["A"]);
    let first = import_batch(&input, &mut source, &storage).await;
    assert_eq!((first.created, first.failed, first.exit_code()), (3, 0, 0));
    assert_eq!(storage.objects.borrow().len(), 3);
    let second = import_batch(&input, &mut source, &storage).await;
    assert_eq!((second.skipped, second.created), (3, 0));
    assert_eq!(storage.writes.borrow().len(), 3);
    let retired = key(AssetKind::Item, "B");
    let retired_sha = storage.objects.borrow()[&retired].sha256.clone();
    source.image = png([8, 7, 6, 5]);
    let later = import_batch(&manifest(&["A"], &["A"]), &mut source, &storage).await;
    assert_eq!(later.updated, 2);
    assert_eq!(storage.objects.borrow().len(), 3);
    assert_eq!(storage.objects.borrow()[&retired].sha256, retired_sha);
    storage
        .objects
        .borrow_mut()
        .get_mut(&key(AssetKind::Skill, "A"))
        .unwrap()
        .content_type = None;
    let corrected = import_batch(&manifest(&["A"], &["A"]), &mut source, &storage).await;
    assert_eq!((corrected.updated, corrected.skipped), (1, 1));
}

#[tokio::test]
async fn partial_failures_report_each_identity_and_recover_on_retry() {
    let mut source = source();
    let mut storage = FakeStorage::default();
    let input = manifest(&["A", "B", "C", "D", "E", "F", "G"], &[]);
    let asset = process_png(&source.image).unwrap();
    storage
        .objects
        .borrow_mut()
        .insert(key(AssetKind::Item, "A"), metadata(&asset));
    storage.objects.borrow_mut().insert(
        key(AssetKind::Item, "B"),
        metadata(&process_png(&png([4, 3, 2, 1])).unwrap()),
    );
    storage.fail_head.insert(key(AssetKind::Item, "D"));
    storage.fail_put.insert(key(AssetKind::Item, "E"));
    source
        .failures
        .insert("F".into(), AssetError::new("source", "RATE_LIMIT"));
    let report = import_batch(&input, &mut source, &storage).await;
    assert_eq!(
        (
            report.created,
            report.updated,
            report.skipped,
            report.failed,
            report.unprocessed
        ),
        (1, 1, 1, 3, 1)
    );
    assert_eq!(report.exit_code(), 3);
    let value = serde_json::to_value(report).unwrap();
    assert_eq!(value["status"], "partial");
    assert_eq!(value["errors"][0]["uniqueName"], "D");
    assert_eq!(value["errors"][1]["code"], "PUT_FAILED");
    assert_eq!(value["errors"][2]["code"], "RATE_LIMIT");
    assert!(!storage.writes.borrow().contains(&key(AssetKind::Item, "D")));
    assert!(!source.calls.contains(&"G".into()));
    storage.fail_head.clear();
    storage.fail_put.clear();
    source.failures.clear();
    let retry = import_batch(&input, &mut source, &storage).await;
    assert_eq!((retry.created, retry.skipped, retry.exit_code()), (4, 3, 0));
    assert_eq!(storage.objects.borrow().len(), 7);
}

#[tokio::test]
async fn bucket_failure_prevents_source_requests_and_bad_images_prevent_writes() {
    let mut source = source();
    let storage = FakeStorage::default();
    let input = manifest(&["A"], &[]);
    storage.unavailable.set(true);
    let report = import_batch(&input, &mut source, &storage).await;
    assert_eq!((report.unprocessed, report.exit_code()), (1, 3));
    assert_eq!(report.global_error.unwrap().code, "BUCKET_UNAVAILABLE");
    assert!(source.calls.is_empty());
    storage.unavailable.set(false);
    source.image = b"bad".to_vec();
    let report = import_batch(&input, &mut source, &storage).await;
    assert_eq!(report.failed, 1);
    assert_eq!(report.exit_code(), 3);
    assert!(storage.writes.borrow().is_empty());
}
