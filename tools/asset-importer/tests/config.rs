use asset_importer::config::StorageConfig;

fn env(key: &str) -> Option<String> {
    Some(
        match key {
            "ASSET_S3_ENDPOINT" => "http://127.0.0.1:9000",
            "ASSET_S3_BUCKET" => "assets-test",
            "ASSET_S3_REGION" => "us-east-1",
            "ASSET_S3_ACCESS_KEY_ID" => "fake-access",
            "ASSET_S3_SECRET_ACCESS_KEY" => "fake-secret",
            _ => return None,
        }
        .to_owned(),
    )
}

#[test]
fn explicit_configuration_and_invalid_values() {
    let config = StorageConfig::from_env(env).unwrap();
    assert_eq!(config.bucket, "assets-test");
    assert_eq!(config.endpoint, "http://127.0.0.1:9000");
    assert_eq!(config.region, "us-east-1");
    for (key, value) in [
        ("ASSET_S3_ENDPOINT", "http://example.org"),
        ("ASSET_S3_ENDPOINT", "https://user@localhost"),
        ("ASSET_S3_ENDPOINT", "https://localhost/path"),
        ("ASSET_S3_BUCKET", "Bad"),
        ("ASSET_S3_BUCKET", "a..b"),
        ("ASSET_S3_BUCKET", "127.0.0.1"),
        ("ASSET_S3_SESSION_TOKEN", ""),
        ("ASSET_S3_ACCESS_KEY_ID", ""),
        ("ASSET_S3_REGION", " "),
    ] {
        assert!(
            StorageConfig::from_env(|name| if name == key {
                Some(value.into())
            } else {
                env(name)
            })
            .is_err()
        );
    }
    let error = StorageConfig::from_env(|name| {
        if name == "ASSET_S3_SECRET_ACCESS_KEY" {
            None
        } else {
            env(name)
        }
    })
    .err()
    .unwrap();
    assert!(!format!("{error:?}").contains("fake-secret"));
}
