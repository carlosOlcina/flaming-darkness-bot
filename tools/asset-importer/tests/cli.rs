use std::{
    fs,
    path::PathBuf,
    process::Command,
    time::{SystemTime, UNIX_EPOCH},
};

mod common;

fn cli() -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_asset-importer"));
    command.env_clear();
    // On Windows, the runtime needs the system directory variable.
    if let Some(root) = std::env::var_os("SystemRoot") {
        command.env("SystemRoot", root);
    }
    command
}

struct TempManifest(PathBuf);

impl TempManifest {
    fn new() -> Self {
        let timestamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "asset-importer-{}-{timestamp}.json",
            std::process::id()
        ));
        fs::write(
            &path,
            serde_json::to_vec(&serde_json::json!({
                "schemaVersion": 1, "catalogSource": "https://github.com/ao-data/ao-bin-dumps",
                "catalogRevision": "a".repeat(40), "items": ["A"], "skills": []
            }))
            .unwrap(),
        )
        .unwrap();
        Self(path)
    }
}

impl Drop for TempManifest {
    fn drop(&mut self) {
        fs::remove_file(&self.0).unwrap();
    }
}

#[test]
fn executable_help_and_invalid_preflight_exit_codes() {
    let help = cli().arg("--help").output().unwrap();
    assert!(help.status.success());
    assert!(
        String::from_utf8(help.stdout)
            .unwrap()
            .contains("S3 bucket")
    );
    let unsupported = cli().arg("upload").output().unwrap();
    assert_eq!(unsupported.status.code(), Some(1));
    let absent = cli()
        .args(["import", "--manifest", "absent-fixture.json"])
        .output()
        .unwrap();
    assert_eq!(absent.status.code(), Some(2));
    let manifest = TempManifest::new();
    let invalid = cli()
        .args(["import", "--manifest"])
        .arg(&manifest.0)
        .env("ASSET_S3_SECRET_ACCESS_KEY", "sensitive-fake-secret")
        .env("AWS_ACCESS_KEY_ID", "unrelated-profile")
        .output()
        .unwrap();
    assert_eq!(invalid.status.code(), Some(1));
    assert!(invalid.stdout.is_empty());
    let error = String::from_utf8(invalid.stderr).unwrap();
    assert!(error.contains("INVALID_STORAGE_CONFIGURATION"));
    assert!(!error.contains("sensitive-fake-secret"));
    assert!(!error.contains("unrelated-profile"));
}

#[test]
fn executable_reports_bucket_failure_as_partial_without_leaking_credentials() {
    let mut error_body = common::sample_png([1, 2, 3, 4]);
    error_body.extend_from_slice(b"fake-storage-secret");
    let (endpoint, server) = common::serve(vec![
        common::Reply::status("403 Forbidden")
            .header("X-Error", "fake-storage-secret")
            .body(error_body),
    ]);
    let manifest = TempManifest::new();
    let output = cli()
        .args(["import", "--manifest"])
        .arg(&manifest.0)
        .env("ASSET_S3_ENDPOINT", endpoint)
        .env("ASSET_S3_BUCKET", "assets-test")
        .env("ASSET_S3_REGION", "us-east-1")
        .env("ASSET_S3_ACCESS_KEY_ID", "fake-access")
        .env("ASSET_S3_SECRET_ACCESS_KEY", "fake-storage-secret")
        .output()
        .unwrap();
    assert_eq!(output.status.code(), Some(3));
    assert!(output.stderr.is_empty());
    let text = String::from_utf8(output.stdout).unwrap();
    assert!(!text.contains("fake-storage-secret"));
    let report: serde_json::Value = serde_json::from_str(&text).unwrap();
    assert_eq!(report["status"], "partial");
    assert_eq!(report["unprocessed"], 1);
    assert_eq!(report["globalError"]["code"], "ACCESS_DENIED");
    let requests = server.join().unwrap();
    assert_eq!(requests.len(), 1);
    assert!(requests[0].headers.starts_with("HEAD /assets-test"));
    assert!(requests[0].body.is_empty());
    let _ = requests[0].instant;
}
