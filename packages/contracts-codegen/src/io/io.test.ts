import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { clearGenerated, readGenerated, writeFiles } from "./files.js";
import { sha256 } from "./hash.js";
import { listFiles, loadYaml, loadYamlDir } from "./yaml.js";

const dirs: string[] = [];
const tmp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "codegen-io-"));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  dirs.splice(0).forEach((d) => {
    rmSync(d, { recursive: true, force: true });
  });
});

describe("io", () => {
  it("hashes deterministically", () => {
    expect(sha256("a")).toBe("ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb");
  });

  it("loads yaml files sorted by name", () => {
    const dir = tmp();
    writeFileSync(join(dir, "b.yaml"), "x: 2");
    writeFileSync(join(dir, "a.yaml"), "x: 1");
    writeFileSync(join(dir, "c.txt"), "no");
    expect(listFiles(dir, ".yaml")).toEqual(["a.yaml", "b.yaml"]);
    expect(Object.keys(loadYamlDir(dir, ".yaml"))).toEqual(["a.yaml", "b.yaml"]);
    expect(loadYaml(join(dir, "a.yaml"))).toEqual({ x: 1 });
  });

  it("writes, reads and clears generated files but keeps unrelated ones", () => {
    const dir = join(tmp(), "out");
    writeFiles(dir, new Map([["a.ts", "A"], ["README.md", "R"]]));
    writeFileSync(join(dir, "keep.json"), "{}");
    expect([...readGenerated(dir).keys()]).toEqual(["README.md", "a.ts"]);
    clearGenerated(dir);
    expect(readGenerated(dir).size).toBe(0);
    expect(readGenerated(join(dir, "missing")).size).toBe(0);
  });
});
