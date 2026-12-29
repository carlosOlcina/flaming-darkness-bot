use crate::{AssetError, config::StorageConfig, processing::ProcessedAsset};
use aws_sdk_s3::{
    Client,
    config::{
        Credentials, Region, RequestChecksumCalculation, retry::RetryConfig, timeout::TimeoutConfig,
    },
    primitives::ByteStream,
};
use std::time::Duration;

const MIME: &str = "image/png";
const SHA_METADATA: &str = "sha256";

#[derive(Clone, Debug)]
pub struct ObjectMetadata {
    pub length: Option<i64>,
    pub content_type: Option<String>,
    pub sha256: Option<String>,
}

impl ObjectMetadata {
    pub fn matches(&self, asset: &ProcessedAsset) -> bool {
        self.length == Some(asset.bytes.len() as i64)
            && self.content_type.as_deref() == Some(MIME)
            && self.sha256.as_deref() == Some(&asset.sha256)
    }
}

pub trait Storage {
    fn verify_bucket(&self) -> impl std::future::Future<Output = Result<(), AssetError>>;
    fn head(
        &self,
        key: &str,
    ) -> impl std::future::Future<Output = Result<Option<ObjectMetadata>, AssetError>>;
    fn put(
        &self,
        key: &str,
        asset: &ProcessedAsset,
    ) -> impl std::future::Future<Output = Result<(), AssetError>>;
}

fn error(code: &'static str) -> AssetError {
    AssetError::new("storage", code)
}

pub struct S3Storage {
    client: Client,
    bucket: String,
}

impl S3Storage {
    pub fn new(config: StorageConfig) -> Self {
        let credentials = Credentials::new(
            config.access_key,
            config.secret_key,
            config.session_token,
            None,
            "asset-importer",
        );
        let builder = aws_sdk_s3::Config::builder()
            .behavior_version_latest()
            .credentials_provider(credentials)
            .region(Region::new(config.region))
            .endpoint_url(config.endpoint)
            .force_path_style(true)
            .request_checksum_calculation(RequestChecksumCalculation::WhenRequired)
            .retry_config(RetryConfig::standard().with_max_attempts(3))
            .timeout_config(
                TimeoutConfig::builder()
                    .operation_timeout(Duration::from_secs(60))
                    .build(),
            );
        Self {
            client: Client::from_conf(builder.build()),
            bucket: config.bucket,
        }
    }
}

impl Storage for S3Storage {
    async fn verify_bucket(&self) -> Result<(), AssetError> {
        self.client
            .head_bucket()
            .bucket(&self.bucket)
            .send()
            .await
            .map(|_| ())
            .map_err(|failure| {
                if failure
                    .raw_response()
                    .is_some_and(|response| response.status().as_u16() == 403)
                {
                    error("ACCESS_DENIED")
                } else {
                    error("BUCKET_UNAVAILABLE")
                }
            })
    }

    async fn head(&self, key: &str) -> Result<Option<ObjectMetadata>, AssetError> {
        match self
            .client
            .head_object()
            .bucket(&self.bucket)
            .key(key)
            .send()
            .await
        {
            Ok(result) => Ok(Some(ObjectMetadata {
                length: result.content_length(),
                content_type: result.content_type().map(str::to_owned),
                sha256: result
                    .metadata()
                    .and_then(|metadata| metadata.get(SHA_METADATA))
                    .cloned(),
            })),
            Err(failure) => {
                match failure
                    .raw_response()
                    .map(|response| response.status().as_u16())
                {
                    Some(404)
                        if failure
                            .as_service_error()
                            .is_some_and(|err| err.is_not_found()) =>
                    {
                        Ok(None)
                    }
                    Some(403) => Err(error("ACCESS_DENIED")),
                    _ => Err(error("HEAD_FAILED")),
                }
            }
        }
    }

    async fn put(&self, key: &str, asset: &ProcessedAsset) -> Result<(), AssetError> {
        self.client
            .put_object()
            .bucket(&self.bucket)
            .key(key)
            .body(ByteStream::from(asset.bytes.clone()))
            .content_type(MIME)
            .content_length(asset.bytes.len() as i64)
            .metadata(SHA_METADATA, &asset.sha256)
            .send()
            .await
            .map(|_| ())
            .map_err(|failure| {
                if failure
                    .raw_response()
                    .is_some_and(|response| response.status().as_u16() == 403)
                {
                    error("ACCESS_DENIED")
                } else {
                    error("PUT_FAILED")
                }
            })
    }
}
