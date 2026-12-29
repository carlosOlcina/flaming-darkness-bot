use crate::{AssetError, key::AssetKind, manifest::AssetIdentity};
use serde::Serialize;

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Diagnostic {
    kind: AssetKind,
    unique_name: String,
    #[serde(flatten)]
    error: AssetError,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct BatchReport {
    pub status: &'static str,
    pub catalog_revision: String,
    pub total: usize,
    pub created: usize,
    pub updated: usize,
    pub skipped: usize,
    pub failed: usize,
    pub unprocessed: usize,
    pub errors: Vec<Diagnostic>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub global_error: Option<AssetError>,
}

impl BatchReport {
    pub fn new(catalog_revision: &str, total: usize) -> Self {
        Self {
            status: "complete",
            catalog_revision: catalog_revision.to_owned(),
            total,
            created: 0,
            updated: 0,
            skipped: 0,
            failed: 0,
            unprocessed: 0,
            errors: Vec::new(),
            global_error: None,
        }
    }

    pub fn fail(&mut self, identity: AssetIdentity, error: AssetError) {
        self.failed += 1;
        self.status = "partial";
        self.errors.push(Diagnostic {
            kind: identity.kind,
            unique_name: identity.unique_name,
            error,
        });
    }

    pub fn abort_remaining(&mut self) {
        self.status = "partial";
        self.unprocessed = self.total - self.created - self.updated - self.skipped - self.failed;
    }

    pub fn exit_code(&self) -> u8 {
        if self.failed > 0 || self.unprocessed > 0 {
            3
        } else {
            0
        }
    }
}
