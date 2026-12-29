pub mod batch;
pub mod config;
pub mod key;
pub mod manifest;
pub mod processing;
pub mod report;
pub mod source;
pub mod storage;

#[derive(Clone, Copy, Debug, Eq, PartialEq, serde::Serialize)]
pub struct AssetError {
    pub stage: &'static str,
    pub code: &'static str,
}

impl AssetError {
    pub const fn new(stage: &'static str, code: &'static str) -> Self {
        Self { stage, code }
    }
}
