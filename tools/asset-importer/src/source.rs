use crate::{
    AssetError,
    key::{AssetKind, encode_id},
    manifest::AssetIdentity,
};
use reqwest::{Client, StatusCode, header};
use std::time::{Duration, SystemTime};
use tokio::time::{Instant, sleep, sleep_until};

const RENDER_ORIGIN: &str = "https://render.albiononline.com";
const MAX_BYTES: usize = 8 * 1024 * 1024;
const MAX_ATTEMPTS: u32 = 3;
const MAX_RETRY_WAIT: Duration = Duration::from_secs(60);
const MIN_INTERVAL: Duration = Duration::from_millis(500);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);

pub trait Source {
    fn fetch(
        &mut self,
        identity: &AssetIdentity,
    ) -> impl std::future::Future<Output = Result<Vec<u8>, AssetError>>;
}

enum Failure {
    Permanent(AssetError),
    Temporary(AssetError, Option<Duration>),
}

fn error(code: &'static str) -> AssetError {
    AssetError::new("source", code)
}

pub struct RenderSource {
    client: Client,
    origin: String,
    last_start: Option<Instant>,
}

impl RenderSource {
    pub fn new() -> Result<Self, AssetError> {
        Self::with_origin(RENDER_ORIGIN)
    }

    pub fn with_origin(origin: &str) -> Result<Self, AssetError> {
        Self::with_timeout(origin, REQUEST_TIMEOUT)
    }

    fn with_timeout(origin: &str, timeout: Duration) -> Result<Self, AssetError> {
        let client = Client::builder()
            .no_proxy()
            .retry(reqwest::retry::never())
            .redirect(reqwest::redirect::Policy::none())
            .timeout(timeout)
            .build()
            .map_err(|_| error("CLIENT_ERROR"))?;
        Ok(Self {
            client,
            origin: origin.to_owned(),
            last_start: None,
        })
    }

    fn url(&self, identity: &AssetIdentity) -> Result<String, AssetError> {
        let id = encode_id(&identity.unique_name)?;
        let (kind, query) = match identity.kind {
            AssetKind::Item => ("item", "quality=1&size=217&locale=en"),
            AssetKind::Skill => ("spell", "size=172&locale=en"),
        };
        Ok(format!("{}/v1/{kind}/{id}.png?{query}", self.origin))
    }

    async fn attempt(&mut self, url: &str) -> Result<Vec<u8>, Failure> {
        if let Some(last) = self.last_start {
            sleep_until(last + MIN_INTERVAL).await;
        }
        self.last_start = Some(Instant::now());
        let transport = |_| Failure::Temporary(error("TRANSPORT_ERROR"), None);
        let mut response = self.client.get(url).send().await.map_err(transport)?;
        let status = response.status();
        if status == StatusCode::TOO_MANY_REQUESTS {
            let delay = response
                .headers()
                .get(header::RETRY_AFTER)
                .and_then(|header| header.to_str().ok())
                .and_then(retry_after);
            return Err(Failure::Temporary(error("RATE_LIMIT"), delay));
        }
        if status == StatusCode::REQUEST_TIMEOUT || status.is_server_error() {
            return Err(Failure::Temporary(error("HTTP_TEMPORARY"), None));
        }
        if status != StatusCode::OK {
            let code = if status == StatusCode::NOT_FOUND {
                "HTTP_NOT_FOUND"
            } else {
                "HTTP_UNEXPECTED"
            };
            return Err(Failure::Permanent(error(code)));
        }
        if !response
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.parse::<mime::Mime>().ok())
            .is_some_and(|value| value.type_() == mime::IMAGE && value.subtype() == mime::PNG)
        {
            return Err(Failure::Permanent(error("INVALID_MIME")));
        }
        if response
            .content_length()
            .is_some_and(|length| length > MAX_BYTES as u64)
        {
            return Err(Failure::Permanent(error("BODY_TOO_LARGE")));
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(transport)? {
            if chunk.len() > MAX_BYTES - bytes.len() {
                return Err(Failure::Permanent(error("BODY_TOO_LARGE")));
            }
            bytes.extend_from_slice(&chunk);
        }
        Ok(bytes)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{io::Write, net::TcpListener, thread};

    #[test]
    fn parses_retry_after_seconds_and_http_dates() {
        assert_eq!(retry_after("61"), Some(Duration::from_secs(61)));
        assert_eq!(retry_after("invalid"), None);
        assert_eq!(
            retry_after("Sun, 06 Nov 1994 08:49:37 GMT"),
            Some(Duration::ZERO)
        );
        let future = httpdate::fmt_http_date(SystemTime::now() + Duration::from_secs(90));
        assert!(retry_after(&future).is_some_and(|wait| wait > MAX_RETRY_WAIT));
    }

    #[tokio::test]
    async fn request_timeout_covers_the_body() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let endpoint = format!("http://{}", listener.local_addr().unwrap());
        let server = thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            stream
                .write_all(
                    b"HTTP/1.1 200 OK\r\nContent-Type: image/png\r\nContent-Length: 10\r\n\r\n",
                )
                .unwrap();
            thread::sleep(Duration::from_millis(500));
        });
        let mut source = RenderSource::with_timeout(&endpoint, Duration::from_millis(100)).unwrap();
        let result = source.attempt(&endpoint).await;
        assert!(
            matches!(result, Err(Failure::Temporary(error, _)) if error.code == "TRANSPORT_ERROR")
        );
        server.join().unwrap();
    }
}

fn retry_after(value: &str) -> Option<Duration> {
    if let Ok(seconds) = value.trim().parse::<u64>() {
        return Some(Duration::from_secs(seconds));
    }
    httpdate::parse_http_date(value)
        .ok()
        .map(|date| date.duration_since(SystemTime::now()).unwrap_or_default())
}

impl Source for RenderSource {
    async fn fetch(&mut self, identity: &AssetIdentity) -> Result<Vec<u8>, AssetError> {
        let url = self.url(identity)?;
        for attempt in 1..=MAX_ATTEMPTS {
            match self.attempt(&url).await {
                Ok(bytes) => return Ok(bytes),
                Err(Failure::Permanent(error)) => return Err(error),
                Err(Failure::Temporary(error, delay)) => {
                    if attempt == MAX_ATTEMPTS || delay.is_some_and(|wait| wait > MAX_RETRY_WAIT) {
                        return Err(error);
                    }
                    sleep(Duration::from_secs(u64::from(attempt)).max(delay.unwrap_or_default()))
                        .await;
                }
            }
        }
        unreachable!("attempt count is nonzero")
    }
}
