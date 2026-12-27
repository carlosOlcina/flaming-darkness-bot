import { run } from "./cli.js";

const result = await run(process.argv.slice(2));
if (result.exitCode === 0) {
  console.log(result.message);
} else {
  console.error(result.message);
}
process.exitCode = result.exitCode;
