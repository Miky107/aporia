// Builds the Skill (skills/aporia/SKILL.md and its references/) from the same playbooks and guide text the server returns, so
// the Skill and the server cannot drift. The plugin reads skills/ at its root. Run with `pnpm --dir apps/mcp skill`; the output
// is regenerated on every run.
import { guidanceRevision } from "../src/guide/runtime.js";
import { rm, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MODE_NAMES } from "../src/domain/types.js";
import {
  FLOWS,
  SHARED,
  AUTHORING,
  createPlaybooks,
  packageRoot,
  type Playbooks,
} from "../src/guide/playbooks.js";
import { GUIDE_TOPICS, guideTopic, type GuideDeps } from "../src/guide/index.js";
import { loadLibrary } from "../src/scenes/library.js";
import { DESCRIPTION, MODE_CHECK, OVERVIEW, ROUTING } from "./guidance.js";

const ROOT = packageRoot(fileURLToPath(import.meta.url));

/** Writes a file, creating its directory first. */
async function write(path: string, body: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, body.endsWith("\n") ? body : `${body}\n`);
}

const skillBody = (): string[] => [
  "# Aporia",
  "",
  OVERVIEW,
  "",
  "## Start",
  "",
  ...ROUTING.map((rule) => `- ${rule}`),
  "",
  MODE_CHECK,
  "",
  "## Reference",
  "",
  '- [session](references/session.md): detailed conversation policy, also available through aporia_guide topic "session".',
  "- `references/modes/<mode>.md`: the playbook of each mode (learn, discover, create, build, diagnose).",
  ...SHARED.map(
    (name) =>
      `- [${name}](references/shared/${name}.md): shared procedure; also available through aporia_guide topic "${name}".`,
  ),
  ...AUTHORING.map(
    (name) =>
      `- [${name}](references/authoring/${name}.md): read when authoring this capability; aporia_guide topic "${name}".`,
  ),
  "- `references/shared.md` combines those sections for hosts that need one file; prefer the relevant individual section.",
  "- `references/flows/<flow>.md`: course, stuck, explanation, review, defense and urgency.",
  "- `references/primitives/<type>.md`: complete catalog metadata, including nested fields and expression scopes; also available as aporia_guide primitive.<type>.",
  "- `references/scenes/overview.md`: how to choose a scene representation; `references/scenes/<representation>.md` gives one in detail.",
];

async function writeModes(playbooks: Playbooks, references: string): Promise<void> {
  await write(
    join(references, "session.md"),
    guideTopic("session", { playbooks, library: new Map() }) ?? "",
  );
  for (const mode of MODE_NAMES)
    await write(join(references, "modes", `${mode}.md`), playbooks.mode(mode));
  await write(join(references, "shared.md"), playbooks.shared());
  for (const section of SHARED)
    await write(join(references, "shared", `${section}.md`), playbooks.shared(section));
  for (const section of AUTHORING)
    await write(join(references, "authoring", `${section}.md`), playbooks.shared(section));
  for (const flow of FLOWS) {
    const text = playbooks.flow(flow);
    if (text === undefined) throw new Error(`the playbooks have no flow "${flow}"`);
    await write(join(references, "flows", `${flow}.md`), text);
  }
}

/** Writes the scenes overview and one file per representation; the aliases name the same text, so they are skipped. */
async function writeScenes(deps: GuideDeps, references: string): Promise<void> {
  for (const topic of GUIDE_TOPICS) {
    if (topic !== "scenes" && !topic.startsWith("scenes.")) continue;
    const text = guideTopic(topic, deps);
    if (text === undefined) throw new Error(`the guide has no text for the topic "${topic}"`);
    const name = topic === "scenes" ? "overview" : topic.slice("scenes.".length);
    await write(join(references, "scenes", `${name}.md`), text);
  }
}

export async function buildSkill(
  root = ROOT,
  skillDir = join(root, "skills", "aporia"),
): Promise<void> {
  await rm(skillDir, { recursive: true, force: true });
  const references = join(skillDir, "references");
  const playbooks = createPlaybooks(root);
  await writeModes(playbooks, references);
  const deps = { playbooks, library: loadLibrary(root) };
  await writeScenes(deps, references);
  for (const topic of GUIDE_TOPICS.filter((name) => name.startsWith("primitive."))) {
    const text = guideTopic(topic, deps);
    if (text !== undefined)
      await write(join(references, "primitives", `${topic.slice(10)}.md`), text);
  }
  const frontmatter = [
    "---",
    "name: aporia",
    `description: ${JSON.stringify(DESCRIPTION)}`,
    "---",
    "",
  ];
  const revision = guidanceRevision(root);
  await write(
    join(skillDir, "SKILL.md"),
    [
      ...frontmatter,
      ...skillBody(),
      "",
      `Guidance revision: ${revision}. Pass it as guidanceRevision to aporia_begin when that field is available. Missing runtime identity means compatibility is unverified; never assume a published update is loaded.`,
    ].join("\n"),
  );
  if (skillDir === join(root, "skills", "aporia"))
    await write(
      join(root, "dist", "guidance.json"),
      JSON.stringify({ guidanceRevision: revision }),
    );
  console.log(
    `skill written to ${skillDir}: ${String(MODE_NAMES.length)} modes, ${String(SHARED.length)} shared files, ${String(FLOWS.length)} flows`,
  );
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  buildSkill().catch((error: unknown) => {
    console.error(`build-skill failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
