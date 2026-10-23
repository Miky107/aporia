import { readFileSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, it } from "vitest";
import { guidanceCompatibility, guidanceRevision, runtimeIdentity } from "./runtime.js";
const root = fileURLToPath(new URL("../..", import.meta.url));
const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});
it("identifies matching, mismatched and unreported client guidance without claiming installation proof", () => {
  const runtime = runtimeIdentity(root);
  expect(runtime.serverVersion).toBe(
    (JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string }).version,
  );
  expect(guidanceCompatibility(runtime).status).toBe("unreported");
  expect(guidanceCompatibility(runtime, runtime.guidanceRevision).status).toBe("matching");
  expect(guidanceCompatibility(runtime, "0".repeat(64))).toMatchObject({ status: "mismatched" });
});

it("changes the revision when instruction sources change and loads the same identity from a packaged root", async () => {
  const dir = await mkdtemp(join(tmpdir(), "aporia-guidance-identity-"));
  dirs.push(dir);
  for (const path of ["playbooks", "src/guide", "scripts"])
    await mkdir(join(dir, path), { recursive: true });
  await cp(join(root, "playbooks"), join(dir, "playbooks"), { recursive: true });
  await cp(join(root, "src/guide"), join(dir, "src/guide"), { recursive: true });
  for (const path of ["guidance.ts", "build-skill.ts", "build-hosts.ts"])
    await cp(join(root, "scripts", path), join(dir, "scripts", path));
  const first = guidanceRevision(dir);
  expect(first).toBe(guidanceRevision(root));
  const path = join(dir, "playbooks/shared/moves.md");
  await writeFile(path, `${await readFile(path, "utf8")}\nChanged decision guidance.\n`);
  const changed = guidanceRevision(dir);
  expect(changed).not.toBe(first);
  await rm(join(dir, "scripts"), { recursive: true });
  await mkdir(join(dir, "dist"));
  await writeFile(join(dir, "package.json"), JSON.stringify({ version: "1.2.3" }));
  await writeFile(join(dir, "dist/guidance.json"), JSON.stringify({ guidanceRevision: changed }));
  expect(runtimeIdentity(dir)).toMatchObject({ serverVersion: "1.2.3", guidanceRevision: changed });
});
