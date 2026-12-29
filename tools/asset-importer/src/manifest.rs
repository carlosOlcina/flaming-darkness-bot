use crate::{
    AssetError,
    key::{AssetKind, encode_id},
};
use serde::Deserialize;
use std::{collections::HashSet, fs::File, io::Read, path::Path};

const MAX_MANIFEST_BYTES: u64 = 16 * 1024 * 1024;
const CATALOG_SOURCE: &str = "https://github.com/ao-data/ao-bin-dumps";

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Manifest {
    schema_version: u32,
    catalog_source: String,
    pub catalog_revision: String,
    pub items: Vec<String>,
    pub skills: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct AssetIdentity {
    pub kind: AssetKind,
    pub unique_name: String,
}

fn invalid() -> AssetError {
    AssetError::new("manifest", "INVALID_MANIFEST")
}

impl Manifest {
    pub fn from_bytes(bytes: &[u8]) -> Result<Self, AssetError> {
        if bytes.len() as u64 > MAX_MANIFEST_BYTES {
            return Err(invalid());
        }
        let mut manifest: Self = serde_json::from_slice(bytes).map_err(|_| invalid())?;
        if manifest.schema_version != 1
            || manifest.catalog_source != CATALOG_SOURCE
            || manifest.catalog_revision.len() != 40
            || !manifest
                .catalog_revision
                .bytes()
                .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
            || manifest.items.is_empty()
        {
            return Err(invalid());
        }
        for ids in [&mut manifest.items, &mut manifest.skills] {
            let mut seen = HashSet::new();
            for id in ids.iter() {
                encode_id(id)?;
                if !seen.insert(id) {
                    return Err(invalid());
                }
            }
            ids.sort();
        }
        Ok(manifest)
    }

    pub fn read(path: &Path) -> Result<Self, AssetError> {
        let file = File::open(path).map_err(|_| invalid())?;
        let mut bytes = Vec::new();
        file.take(MAX_MANIFEST_BYTES + 1)
            .read_to_end(&mut bytes)
            .map_err(|_| invalid())?;
        Self::from_bytes(&bytes)
    }

    pub fn identities(&self) -> impl Iterator<Item = AssetIdentity> + '_ {
        self.items
            .iter()
            .map(|id| AssetIdentity {
                kind: AssetKind::Item,
                unique_name: id.clone(),
            })
            .chain(self.skills.iter().map(|id| AssetIdentity {
                kind: AssetKind::Skill,
                unique_name: id.clone(),
            }))
    }
}
