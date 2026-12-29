use asset_importer::key::{AssetKind, asset_key};
use serde::Deserialize;

#[derive(Deserialize)]
struct Vector {
    kind: AssetKind,
    id: String,
    key: Option<String>,
}

#[test]
fn shared_key_vectors_are_exact() {
    let json = include_str!("../../../packages/albion-sdk/test/fixtures/asset-key-cases.json");
    let vectors: Vec<Vector> = serde_json::from_str(json).unwrap();
    let mut keys = std::collections::HashSet::new();
    for vector in vectors {
        let actual = asset_key(vector.kind, &vector.id);
        match vector.key {
            Some(key) => {
                assert_eq!(actual.unwrap(), key);
                assert!(keys.insert(key));
            }
            None => assert!(actual.is_err()),
        }
    }
    assert!(asset_key(AssetKind::Item, &"é".repeat(128)).is_err());
    assert!(asset_key(AssetKind::Item, &"A".repeat(255)).is_ok());
}
