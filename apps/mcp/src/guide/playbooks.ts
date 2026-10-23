// The method's playbooks (docs/MODES.md) read from apps/mcp/playbooks at runtime. The same files build the Skill.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Mode } from "../domain/types.js";

export const FLOWS = ["course", "stuck", "explanation", "review", "defense", "urgency"] as const;
export type Flow = (typeof FLOWS)[number];

const isFlow = (value: string): value is Flow => FLOWS.some((flow) => flow === value);

/** Shared rules every mode relies on, in reading order. */
export const SHARED = [
  "motion",
  "moves",
  "ladder",
  "self-explanation",
  "practice",
  "recording",
  "figures",
  "design",
  "research",
  "composition",
  "inspection",
] as const;

export interface Playbooks {
  mode(mode: Mode): string;
  shared(section?: (typeof SHARED)[number]): string;
  /** The flow playbook for this name, or undefined when there is no flow by that name. */
  flow(name: string): string | undefined;
}

/** The directory that holds package.json, walking up from `start`: works from src/ and from the bundled dist/. */
export function packageRoot(start: string): string {
  for (let dir = dirname(start); ; dir = dirname(dir)) {
    if (existsSync(join(dir, "package.json"))) return dir;
    if (dirname(dir) === dir) throw new Error(`cannot find package.json above ${start}`);
  }
}

/** Reads the playbook files once and serves them; a missing file is an error, not an empty playbook. */
export function createPlaybooks(root: string): Playbooks {
  const cache = new Map<string, string>();
  const load = (relative: string): string => {
    const hit = cache.get(relative);
    if (hit !== undefined) return hit;
    const text = readFileSync(join(root, "playbooks", relative), "utf8");
    cache.set(relative, text);
    return text;
  };
  return {
    mode: (mode) => load(`modes/${mode}.md`),
    shared: (section) =>
      (section === undefined ? SHARED : [section])
        .map((name) => load(`shared/${name}.md`))
        .join("\n\n"),
    flow: (name) => (isFlow(name) ? load(`flows/${name}.md`) : undefined),
  };
}

/** The playbooks of this checkout or bundle. */
export const defaultPlaybooks = (): Playbooks =>
  createPlaybooks(packageRoot(fileURLToPath(import.meta.url)));
