import { readFile } from "node:fs/promises";
import { assertReleaseIdentity } from "./release-version.js";

const { version } = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
) as {
  version: string;
};
assertReleaseIdentity(version, process.env["GITHUB_REF"], process.env["APORIA_BUILD"]);
console.log(`Release identity verified: ${version}`);
