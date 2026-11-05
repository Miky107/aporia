import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, it } from "vitest";
import { parse } from "yaml";
import { SESSION_CONTINUITY } from "../src/guide/continuity.js";
import { MODE_NAMES } from "../src/domain/types.js";
import { GUIDE_TOPICS, guideTopic } from "../src/guide/index.js";
import { FLOWS, SHARED, createPlaybooks } from "../src/guide/playbooks.js";
import { loadLibrary } from "../src/scenes/library.js";
import { buildHosts } from "./build-hosts.js";
import { buildSkill } from "./build-skill.js";
import { DESCRIPTION, MODE_CHECK, ROUTING, RULES } from "./guidance.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const deps = { playbooks: createPlaybooks(root), library: loadLibrary(root) };
const temporary: string[] = [];
afterEach(async () => {
  await Promise.all(temporary.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});
async function directory(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "aporia-guidance-"));
  temporary.push(path);
  return path;
}

async function built(): Promise<string> {
  const out = join(await directory(), "skill");
  await buildSkill(root, out);
  return out;
}

const read = (out: string, ...parts: string[]): Promise<string> =>
  readFile(join(out, ...parts), "utf8");

it("ships every shared procedure and flow with the same text MCP serves", async () => {
  const out = await built();
  for (const topic of SHARED) {
    const text = await read(out, "references", "shared", `${topic}.md`);
    expect(text.trimEnd()).toBe(guideTopic(topic, deps)?.trimEnd());
  }
  for (const flow of FLOWS) {
    const text = await read(out, "references", "flows", `${flow}.md`);
    expect(text.trimEnd()).toBe(guideTopic(flow, deps)?.trimEnd());
  }
});

it("ships every mode with the shared files it names", async () => {
  const out = await built();
  for (const mode of MODE_NAMES) {
    const text = await read(out, "references", "modes", `${mode}.md`);
    expect(text.trimEnd()).toBe(deps.playbooks.mode(mode).trimEnd());
    for (const match of text.matchAll(/shared\/([a-z-]+)\.md/g)) {
      expect((await stat(join(out, "references", "shared", `${match[1] ?? ""}.md`))).isFile()).toBe(
        true,
      );
    }
  }
});

it("ships the scene guides and a skill whose links resolve", async () => {
  const out = await built();
  for (const topic of GUIDE_TOPICS.filter(
    (name) => name === "scenes" || name.startsWith("scenes.") || name.startsWith("primitive."),
  )) {
    const primitive = topic.startsWith("primitive.");
    const name = topic === "scenes" ? "overview" : topic.slice(primitive ? 10 : 7);
    expect(
      (await read(out, "references", primitive ? "primitives" : "scenes", `${name}.md`)).trimEnd(),
    ).toBe(guideTopic(topic, deps)?.trimEnd());
  }
  const skill = await readFile(join(out, "SKILL.md"), "utf8");
  const metadata = parse(skill.split("---")[1] ?? "") as { description: string };
  expect(metadata.description).toBe(DESCRIPTION);
  expect(skill).toContain(SESSION_CONTINUITY);
  for (const rule of ROUTING) expect(skill).toContain(rule);
  // Recovery must resolve plain reference paths before an MCP server is available.
  for (const match of skill.matchAll(/references\/(?:[a-z-]+\/)*[a-z-]+\.md/g)) {
    expect((await stat(join(out, match[0]))).isFile()).toBe(true);
  }
});

it("keeps the entrypoint small while preserving the full policy on demand", async () => {
  const out = await built();
  expect(Buffer.byteLength(await read(out, "SKILL.md"))).toBeLessThan(8000);
  const session = await read(out, "references", "session.md");
  expect(session.trimEnd()).toBe(guideTopic("session", deps));
  for (const rule of RULES) expect(session).toContain(rule);
});

it("keeps all generated host instructions aligned with the skill rules", async () => {
  const out = join(await directory(), "hosts");
  await buildHosts(out);
  const base = await readFile(join(out, "AGENTS.md"), "utf8");
  expect(base).toContain(SESSION_CONTINUITY);
  for (const file of ["GEMINI.md", ".github/copilot-instructions.md", ".clinerules/aporia.md"]) {
    expect(await readFile(join(out, file), "utf8")).toBe(base);
  }
  expect((await readFile(join(out, ".cursor/rules/aporia.mdc"), "utf8")).endsWith(base)).toBe(true);
  for (const rule of ROUTING) expect(base).toContain(rule);
  expect(Buffer.byteLength(base)).toBeLessThan(6500);
  expect(base.split(MODE_CHECK)).toHaveLength(2);
});
