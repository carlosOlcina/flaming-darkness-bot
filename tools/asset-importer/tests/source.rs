mod common;
use asset_importer::{
    key::AssetKind,
    manifest::AssetIdentity,
    source::{RenderSource, Source},
};
use common::{Reply, sample_png, serve};
use std::time::Duration;

fn identity(kind: AssetKind, id: &str) -> AssetIdentity {
    AssetIdentity {
        kind,
        unique_name: id.into(),
    }
}

fn png() -> Reply {
    Reply::status("200 OK")
        .header("Content-Type", "image/png; name=sample")
        .body(sample_png([1, 2, 3, 127]))
}

#[tokio::test]
async fn exact_paths_and_interval() {
    let (endpoint, server) = serve(vec![png(), png()]);
    let mut source = RenderSource::with_origin(&endpoint).unwrap();
    assert!(
        !source
            .fetch(&identity(AssetKind::Item, "A@4"))
            .await
            .unwrap()
            .is_empty()
    );
    assert!(
        !source
            .fetch(&identity(AssetKind::Skill, "É%"))
            .await
            .unwrap()
            .is_empty()
    );
    let requests = server.join().unwrap();
    assert!(
        requests[0]
            .headers
            .starts_with("GET /v1/item/A%404.png?quality=1&size=217&locale=en ")
    );
    assert!(
        requests[1]
            .headers
            .starts_with("GET /v1/spell/%C3%89%25.png?size=172&locale=en ")
    );
    assert!(requests[1].instant.duration_since(requests[0].instant) >= Duration::from_millis(480));
    assert!(requests.iter().all(|request| request.body.is_empty()));
}

#[tokio::test]
async fn retries_temporary_errors_and_honors_rate_limit() {
    let (endpoint, server) = serve(vec![
        Reply::status("500 Internal Server Error"),
        Reply::status("429 Too Many Requests").header("Retry-After", "3"),
        png(),
    ]);
    let mut source = RenderSource::with_origin(&endpoint).unwrap();
    source
        .fetch(&identity(AssetKind::Item, "ONE"))
        .await
        .unwrap();
    let requests = server.join().unwrap();
    assert!(requests[1].instant.duration_since(requests[0].instant) >= Duration::from_millis(980));
    assert!(requests[2].instant.duration_since(requests[1].instant) >= Duration::from_millis(2980));
}

#[tokio::test]
async fn rejects_nonretryable_responses_and_excess_wait() {
    for (reply, code) in [
        (Reply::status("404 Not Found"), "HTTP_NOT_FOUND"),
        (
            Reply::status("302 Found").header("Location", "https://example.invalid"),
            "HTTP_UNEXPECTED",
        ),
        (
            Reply::status("200 OK").header("Content-Type", "text/plain"),
            "INVALID_MIME",
        ),
        (
            Reply::status("200 OK")
                .header("Content-Type", "image/png")
                .header("Content-Length", "8388609"),
            "BODY_TOO_LARGE",
        ),
        (
            Reply::status("429 Too Many Requests").header("Retry-After", "61"),
            "RATE_LIMIT",
        ),
    ] {
        let (endpoint, server) = serve(vec![reply]);
        let mut source = RenderSource::with_origin(&endpoint).unwrap();
        assert_eq!(
            source
                .fetch(&identity(AssetKind::Item, "ONE"))
                .await
                .unwrap_err()
                .code,
            code
        );
        assert_eq!(server.join().unwrap().len(), 1);
    }
}

#[tokio::test]
async fn persistent_rate_limit_fails_after_three_attempts() {
    let (endpoint, server) = serve(
        (0..3)
            .map(|_| Reply::status("429 Too Many Requests"))
            .collect(),
    );
    let mut source = RenderSource::with_origin(&endpoint).unwrap();
    assert_eq!(
        source
            .fetch(&identity(AssetKind::Item, "ONE"))
            .await
            .unwrap_err()
            .code,
        "RATE_LIMIT"
    );
    assert_eq!(server.join().unwrap().len(), 3);
}

#[tokio::test]
async fn rejects_oversized_streamed_body_without_content_length() {
    let mut body = b"800001\r\n".to_vec();
    body.extend(vec![0; 8 * 1024 * 1024 + 1]);
    body.extend_from_slice(b"\r\n0\r\n\r\n");
    let (endpoint, server) = serve(vec![
        Reply::status("200 OK")
            .header("Content-Type", "image/png")
            .header("Transfer-Encoding", "chunked")
            .body(body),
    ]);
    let mut source = RenderSource::with_origin(&endpoint).unwrap();
    assert_eq!(
        source
            .fetch(&identity(AssetKind::Item, "ONE"))
            .await
            .unwrap_err()
            .code,
        "BODY_TOO_LARGE"
    );
    server.join().unwrap();
}
