use crate::AssetError;
use std::fmt::Write;

#[derive(Clone, Copy, Debug, Eq, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AssetKind {
    Item,
    Skill,
}

pub fn encode_id(id: &str) -> Result<String, AssetError> {
    if id.is_empty()
        || id.len() > 255
        || id.bytes().all(|byte| byte == b' ')
        || matches!(id, "." | "..")
        || id
            .bytes()
            .any(|byte| byte.is_ascii_control() || matches!(byte, b'/' | b'\\'))
    {
        return Err(AssetError::new("manifest", "INVALID_ID"));
    }
    let mut encoded = String::new();
    for byte in id.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            encoded.push(char::from(byte));
        } else {
            write!(encoded, "%{byte:02X}").expect("writing to a String");
        }
    }
    Ok(encoded)
}

pub fn asset_key(kind: AssetKind, unique_name: &str) -> Result<String, AssetError> {
    let directory = match kind {
        AssetKind::Item => "items",
        AssetKind::Skill => "skills",
    };
    Ok(format!(
        "albion/v1/{directory}/{}.png",
        encode_id(unique_name)?
    ))
}
