use crate::AssetError;
use reqwest::Url;

pub struct StorageConfig {
    pub endpoint: String,
    pub bucket: String,
    pub region: String,
    pub access_key: String,
    pub secret_key: String,
    pub session_token: Option<String>,
}

fn invalid() -> AssetError {
    AssetError::new("configuration", "INVALID_STORAGE_CONFIGURATION")
}

fn valid_endpoint(value: &str) -> bool {
    let Ok(url) = Url::parse(value) else {
        return false;
    };
    let Some((_, authority)) = value.split_once("://") else {
        return false;
    };
    if authority.trim_end_matches('/').contains('/')
        || authority.ends_with("//")
        || authority.contains('@')
        || value.trim() != value
        || value.contains('\\')
    {
        return false;
    }
    let is_loopback = url.host_str().is_some_and(|host| {
        host == "localhost"
            || host
                .trim_matches(['[', ']'])
                .parse::<std::net::IpAddr>()
                .is_ok_and(|address| address.is_loopback())
    });
    url.host().is_some()
        && (url.scheme() == "https" || (url.scheme() == "http" && is_loopback))
        && url.username().is_empty()
        && url.password().is_none()
        && url.query().is_none()
        && url.fragment().is_none()
        && url.path() == "/"
}

fn valid_bucket(bucket: &str) -> bool {
    let allowed = |byte: u8| byte.is_ascii_lowercase() || byte.is_ascii_digit();
    (3..=63).contains(&bucket.len())
        && bucket.bytes().next().is_some_and(allowed)
        && bucket.bytes().last().is_some_and(allowed)
        && bucket
            .bytes()
            .all(|byte| allowed(byte) || matches!(byte, b'-' | b'.'))
        && !bucket.contains("..")
        && !(bucket.split('.').count() == 4
            && bucket.split('.').all(|part| part.parse::<u8>().is_ok()))
        && !["xn--", "sthree-", "amzn-s3-demo-"]
            .iter()
            .any(|prefix| bucket.starts_with(prefix))
        && !["-s3alias", "--ol-s3", ".mrap", "--x-s3", "--table-s3"]
            .iter()
            .any(|suffix| bucket.ends_with(suffix))
}

impl StorageConfig {
    pub fn from_env(get: impl Fn(&str) -> Option<String>) -> Result<Self, AssetError> {
        let required = |key| {
            get(key)
                .filter(|value| !value.trim().is_empty())
                .ok_or_else(invalid)
        };
        let endpoint = required("ASSET_S3_ENDPOINT")?;
        let bucket = required("ASSET_S3_BUCKET")?;
        let session_token = get("ASSET_S3_SESSION_TOKEN");
        if !valid_endpoint(&endpoint)
            || !valid_bucket(&bucket)
            || session_token
                .as_ref()
                .is_some_and(|value| value.trim().is_empty())
        {
            return Err(invalid());
        }
        Ok(Self {
            endpoint,
            bucket,
            region: required("ASSET_S3_REGION")?,
            access_key: required("ASSET_S3_ACCESS_KEY_ID")?,
            secret_key: required("ASSET_S3_SECRET_ACCESS_KEY")?,
            session_token,
        })
    }
}
