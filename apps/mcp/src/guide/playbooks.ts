// The method's playbooks read from apps/mcp/playbooks at runtime. The same files build the Skill.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MODE_NAMES, type Mode } from "../domain/types.js";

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
  "authoring",
  "authoring-reference",
  "design",
  "research",
  "nearest-work",
  "blind-review",
  "composition",
  "inspection",
] as const;

export const AUTHORING = ["stage", "mathematics", "cameras", "assets", "localization"] as const;
export type Procedure = (typeof SHARED)[number] | (typeof AUTHORING)[number];
const procedurePath = (name: Procedure): string =>
  `${(AUTHORING as readonly string[]).includes(name) ? "authoring" : "shared"}/${name}.md`;

export interface Playbooks {
  mode(mode: Mode): string;
  shared(section?: Procedure): string;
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

/** Snapshot every guide at startup so an installation refresh cannot mix revisions or remove unread guides. */
export function createPlaybooks(root: string): Playbooks {
  const paths = [
    ...MODE_NAMES.map((mode) => `modes/${mode}.md`),
    ...[...SHARED, ...AUTHORING].map(procedurePath),
    ...FLOWS.map((name) => `flows/${name}.md`),
  ];
  const snapshot = new Map(
    paths.map((path) => [path, readFileSync(join(root, "playbooks", path), "utf8")]),
  );
  const load = (path: string): string => {
    const text = snapshot.get(path);
    if (text === undefined) throw new Error(`guide not in session snapshot: ${path}`);
    return text;
  };
  return {
    mode: (mode) => load(`modes/${mode}.md`),
    shared: (section) =>
      (section === undefined ? SHARED : [section])
        .map((name) => load(procedurePath(name)))
        .join("\n\n"),
    flow: (name) => (isFlow(name) ? load(`flows/${name}.md`) : undefined),
  };
}

/** The playbooks of this checkout or bundle. */
export const defaultPlaybooks = (): Playbooks =>
  createPlaybooks(packageRoot(fileURLToPath(import.meta.url)));
