use crate::{
    AssetError,
    key::asset_key,
    manifest::{AssetIdentity, Manifest},
    processing::process_png,
    report::BatchReport,
    source::Source,
    storage::Storage,
};

enum Publication {
    Created,
    Updated,
    Skipped,
}

async fn publish(
    source: &mut impl Source,
    storage: &impl Storage,
    identity: &AssetIdentity,
) -> Result<Publication, AssetError> {
    let bytes = source.fetch(identity).await?;
    let asset = process_png(&bytes)?;
    let key = asset_key(identity.kind, &identity.unique_name)?;
    let existing = storage.head(&key).await?;
    if existing
        .as_ref()
        .is_some_and(|metadata| metadata.matches(&asset))
    {
        return Ok(Publication::Skipped);
    }
    storage.put(&key, &asset).await?;
    Ok(if existing.is_some() {
        Publication::Updated
    } else {
        Publication::Created
    })
}

pub async fn import_batch(
    manifest: &Manifest,
    source: &mut impl Source,
    storage: &impl Storage,
) -> BatchReport {
    let mut report = BatchReport::new(
        &manifest.catalog_revision,
        manifest.items.len() + manifest.skills.len(),
    );
    if let Err(error) = storage.verify_bucket().await {
        report.global_error = Some(error);
        report.abort_remaining();
        return report;
    }
    for identity in manifest.identities() {
        match publish(source, storage, &identity).await {
            Ok(Publication::Created) => report.created += 1,
            Ok(Publication::Updated) => report.updated += 1,
            Ok(Publication::Skipped) => report.skipped += 1,
            Err(error) => {
                report.fail(identity, error);
                if error.stage == "source" && error.code == "RATE_LIMIT" {
                    report.abort_remaining();
                    break;
                }
            }
        }
    }
    report
}
