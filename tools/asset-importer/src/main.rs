use std::process::ExitCode;

const HELP: &str = "Usage: asset-importer [--help]\nReserved for batch processing Albion assets and uploading to S3.";

fn run(args: &[String]) -> Result<&'static str, &'static str> {
    match args {
        [] => Ok(HELP),
        [arg] if arg == "--help" || arg == "-h" => Ok(HELP),
        _ => Err("Unsupported arguments. Use --help."),
    }
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match run(&args) {
        Ok(message) => {
            println!("{message}");
            ExitCode::SUCCESS
        }
        Err(message) => {
            eprintln!("{message}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn help_describes_s3_import() {
        assert_eq!(run(&[]), Ok(HELP));
        assert_eq!(run(&["--help".to_owned()]), Ok(HELP));
        assert!(HELP.contains("S3"));
    }

    #[test]
    fn rejects_unsupported_arguments() {
        assert_eq!(
            run(&["upload".to_owned()]),
            Err("Unsupported arguments. Use --help.")
        );
    }
}
