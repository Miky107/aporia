import { main } from "./cli/main";

const code = await main(process.argv.slice(2), (text) => {
  process.stdout.write(text);
});
process.exitCode = code;
