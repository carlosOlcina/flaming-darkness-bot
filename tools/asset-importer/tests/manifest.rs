use asset_importer::manifest::Manifest;
use serde_json::json;
use std::path::Path;

fn data() -> serde_json::Value {
    json!({"schemaVersion": 1, "catalogSource": "https://github.com/ao-data/ao-bin-dumps",
        "catalogRevision": "a".repeat(40), "items": ["Z@4", "A"], "skills": ["A"]})
}

#[test]
fn manifest_validates_and_orders_identities() {
    let manifest = Manifest::from_bytes(&serde_json::to_vec(&data()).unwrap()).unwrap();
    assert_eq!(manifest.items, ["A", "Z@4"]);
    assert_eq!(manifest.skills, ["A"]);
    assert_eq!(manifest.identities().count(), 3);
}

#[test]
fn malformed_manifest_is_rejected() {
    for (field, invalid) in [
        ("schemaVersion", json!(2)),
        ("catalogSource", json!("bad")),
        ("catalogRevision", json!("A".repeat(40))),
        ("items", json!([])),
        ("items", json!(["A", "A"])),
        ("skills", json!([".."])),
        ("extra", json!(true)),
    ] {
        let mut value = data();
        value[field] = invalid;
        assert!(Manifest::from_bytes(&serde_json::to_vec(&value).unwrap()).is_err());
    }
    assert!(Manifest::from_bytes(&[0xff]).is_err());
    assert!(Manifest::from_bytes(&vec![0; 16 * 1024 * 1024 + 1]).is_err());
    assert!(Manifest::read(Path::new("does-not-exist.json")).is_err());
}
