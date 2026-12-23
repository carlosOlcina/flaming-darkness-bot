const HELP =
  "Usage: game-data-importer [--help]\nReserved for importing static Albion game data.";

export function run(args: string[]): { message: string; exitCode: number } {
  if (
    args.length === 0 ||
    (args.length === 1 && ["--help", "-h"].includes(args[0]))
  ) {
    return { message: HELP, exitCode: 0 };
  }
  return { message: "Unsupported arguments. Use --help.", exitCode: 1 };
}
