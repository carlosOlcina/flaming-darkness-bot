mod common;
use asset_importer::{
    config::StorageConfig,
    processing::process_png,
    storage::{S3Storage, Storage},
};
use common::{Reply, sample_png, serve};

fn storage(endpoint: String) -> S3Storage {
    S3Storage::new(StorageConfig {
        endpoint,
        bucket: "assets-test".into(),
        region: "us-east-1".into(),
        access_key: "fake-access".into(),
        secret_key: "fake-secret".into(),
        session_token: None,
    })
}

#[tokio::test]
async fn head_and_put_use_path_style_signature_and_integrity_metadata() {
    let asset = process_png(&sample_png([1, 2, 3, 255])).unwrap();
    let (endpoint, server) = serve(vec![
        Reply::status("200 OK"),
        Reply::status("404 Not Found"),
        Reply::status("200 OK"),
        Reply::status("200 OK")
            .header("content-type", "image/png")
            .header("content-length", &asset.bytes.len().to_string())
            .header("x-amz-meta-sha256", &asset.sha256),
    ]);
    let storage = storage(endpoint);
    let key = "albion/v1/items/FIXTURE%404.png";
    storage.verify_bucket().await.unwrap();
    assert!(storage.head(key).await.unwrap().is_none());
    storage.put(key, &asset).await.unwrap();
    assert!(storage.head(key).await.unwrap().unwrap().matches(&asset));
    let requests = server.join().unwrap();
    assert!(requests[0].headers.starts_with("HEAD /assets-test"));
    assert!(
        requests[1]
            .headers
            .starts_with("HEAD /assets-test/albion/v1/items/FIXTURE%25404.png")
    );
    assert!(
        requests[2]
            .headers
            .starts_with("PUT /assets-test/albion/v1/items/FIXTURE%25404.png")
    );
    assert_eq!(requests[2].body, asset.bytes);
    let headers = requests[2].headers.to_ascii_lowercase();
    assert!(headers.contains("content-type: image/png"));
    assert!(headers.contains(&format!("x-amz-meta-sha256: {}", asset.sha256)));
    assert!(headers.contains("authorization: aws4-hmac-sha256 credential=fake-access/"));
    assert!(headers.contains("/us-east-1/s3/aws4_request"));
    assert!(!headers.contains("fake-secret"));
    let _ = requests[0].instant;
}

#[tokio::test]
async fn denies_unauthorized_head_and_reports_failed_put() {
    let asset = process_png(&sample_png([1, 2, 3, 4])).unwrap();
    let (endpoint, server) = serve(vec![
        Reply::status("403 Forbidden"),
        Reply::status("400 Bad Request").body(b"<Error><Code>BadRequest</Code></Error>".to_vec()),
    ]);
    let storage = storage(endpoint);
    assert_eq!(storage.head("key").await.unwrap_err().code, "ACCESS_DENIED");
    assert_eq!(
        storage.put("key", &asset).await.unwrap_err().code,
        "PUT_FAILED"
    );
    let requests = server.join().unwrap();
    assert_eq!(requests.len(), 2);
    assert!(requests[0].headers.starts_with("HEAD "));
    assert!(requests[1].headers.starts_with("PUT "));
}
