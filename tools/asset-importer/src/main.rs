use asset_importer::{
    AssetError, batch::import_batch, config::StorageConfig, manifest::Manifest,
    source::RenderSource, storage::S3Storage,
};
use std::{path::Path, process::ExitCode};

const HELP: &str = "Usage: asset-importer import --manifest <path>\nImport Albion asset icons into an existing S3 bucket.\nUse --help for this message.";

fn failure(error: AssetError, code: u8) -> ExitCode {
    eprintln!(
        "{}",
        serde_json::json!({"status":"error","stage":error.stage,"code":error.code})
    );
    ExitCode::from(code)
}

#[tokio::main]
async fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let path = match args.as_slice() {
        [] => {
            println!("{HELP}");
            return ExitCode::SUCCESS;
        }
        [arg] if arg == "--help" || arg == "-h" => {
            println!("{HELP}");
            return ExitCode::SUCCESS;
        }
        [command, flag, path] if command == "import" && flag == "--manifest" => path,
        _ => return failure(AssetError::new("arguments", "INVALID_ARGUMENTS"), 1),
    };
    let manifest = match Manifest::read(Path::new(path)) {
        Ok(manifest) => manifest,
        Err(error) => return failure(error, 2),
    };
    let config = match StorageConfig::from_env(|name| std::env::var(name).ok()) {
        Ok(config) => config,
        Err(error) => return failure(error, 1),
    };
    let mut source = match RenderSource::new() {
        Ok(source) => source,
        Err(error) => return failure(error, 1),
    };
    let storage = S3Storage::new(config);
    let report = import_batch(&manifest, &mut source, &storage).await;
    println!(
        "{}",
        serde_json::to_string(&report).expect("serializable report")
    );
    ExitCode::from(report.exit_code())
}
