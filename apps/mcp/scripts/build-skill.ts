// Builds the Skill (skills/aporia/SKILL.md and its references/) from the same playbooks and guide text the server returns, so
// the Skill and the server cannot drift. The plugin reads skills/ at its root. Run with `pnpm --dir apps/mcp skill`; the output
// is regenerated on every run.
import { rm, mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MODE_NAMES } from "../src/domain/types.js";
import {
  FLOWS,
  SHARED,
  createPlaybooks,
  packageRoot,
  type Playbooks,
} from "../src/guide/playbooks.js";
import { GUIDE_TOPICS, guideTopic, type GuideDeps } from "../src/guide/index.js";
import { loadLibrary } from "../src/scenes/library.js";
import {
  DESCRIPTION,
  MODE_CHECK,
  OVERVIEW,
  RULES,
  START,
  modeTable,
  toolTable,
} from "./guidance.js";

const ROOT = packageRoot(fileURLToPath(import.meta.url));
const SKILL_DIR = join(ROOT, "skills", "aporia");
const REFERENCES = join(SKILL_DIR, "references");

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
  START,
  "",
  "## Mode",
  "",
  "Infer the mode from the goal and pass it to aporia_begin. Weigh the signals in this order:",
  "",
  ...modeTable(),
  "",
  MODE_CHECK,
  "",
  "## Tools",
  "",
  ...toolTable(),
  "",
  "## Rules",
  "",
  ...RULES.filter((rule) => rule !== MODE_CHECK).map((rule) => `- ${rule}`),
  "",
  "## Reference",
  "",
  "- `references/modes/<mode>.md`: the playbook of each mode (learn, discover, create, build, diagnose).",
  "- `references/shared.md`: the rules every mode relies on (moves, ladder, recording, figures).",
  "- `references/flows/<flow>.md`: course, stuck, explanation, review, defense and urgency.",
  "- `references/scenes/overview.md`: how to choose a scene representation; `references/scenes/<representation>.md` gives one in detail.",
];

async function writeModes(playbooks: Playbooks): Promise<void> {
  for (const mode of MODE_NAMES)
    await write(join(REFERENCES, "modes", `${mode}.md`), playbooks.mode(mode));
  await write(join(REFERENCES, "shared.md"), playbooks.shared());
  for (const flow of FLOWS) {
    const text = playbooks.flow(flow);
    if (text === undefined) throw new Error(`the playbooks have no flow "${flow}"`);
    await write(join(REFERENCES, "flows", `${flow}.md`), text);
  }
}

/** Writes the scenes overview and one file per representation; the aliases name the same text, so they are skipped. */
async function writeScenes(deps: GuideDeps): Promise<void> {
  for (const topic of GUIDE_TOPICS) {
    if (topic !== "scenes" && !topic.startsWith("scenes.")) continue;
    const text = guideTopic(topic, deps);
    if (text === undefined) throw new Error(`the guide has no text for the topic "${topic}"`);
    const name = topic === "scenes" ? "overview" : topic.slice("scenes.".length);
    await write(join(REFERENCES, "scenes", `${name}.md`), text);
  }
}

async function main(): Promise<void> {
  await rm(SKILL_DIR, { recursive: true, force: true });
  const playbooks = createPlaybooks(ROOT);
  await writeModes(playbooks);
  await writeScenes({ playbooks, library: loadLibrary(ROOT) });
  const frontmatter = [
    "---",
    "name: aporia",
    `description: ${JSON.stringify(DESCRIPTION)}`,
    "---",
    "",
  ];
  await write(join(SKILL_DIR, "SKILL.md"), [...frontmatter, ...skillBody()].join("\n"));
  console.log(
    `skill written to ${SKILL_DIR}: ${String(MODE_NAMES.length)} modes, ${String(SHARED.length)} shared files, ${String(FLOWS.length)} flows`,
  );
}

main().catch((error: unknown) => {
  console.error(`build-skill failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
