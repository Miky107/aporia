// One version for every place that declares it: apps/mcp/package.json is the source, and the plugin manifests and
// the MCP server's reported version must match it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { runtimeIdentity } from "../src/guide/runtime.js";

const app = fileURLToPath(new URL("..", import.meta.url));
const repo = join(app, "../..");
const versionOf = (path: string): unknown =>
  (JSON.parse(readFileSync(path, "utf8")) as { version?: unknown }).version;

const SOURCE = versionOf(join(app, "package.json"));
const DECLARED = {
  "root plugin manifest": join(repo, ".claude-plugin/plugin.json"),
  "app plugin manifest": join(app, ".claude-plugin/plugin.json"),
};

describe("version", () => {
  it("has a semver source", () => {
    expect(SOURCE).toMatch(/^\d+\.\d+\.\d+$/);
  });
  it.each(Object.entries(DECLARED))("matches the source in the %s", (_, path) => {
    expect(versionOf(path)).toBe(SOURCE);
  });
  it("is the version the server reports", () => {
    expect(runtimeIdentity(app).serverVersion).toBe(SOURCE);
  });
});
