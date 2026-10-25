// aporia_guide: one topic per call, so the assistant reads only what the moment needs.
import { MODE_NAMES } from "../domain/types.js";
import { RULES, START, toolTable } from "../../scripts/guidance.js";
import { allPrimitives, primitiveEntry } from "../scenes/registry.js";
import type { LibraryScene } from "../scenes/library.js";
import { cheatSheet } from "./cheat-sheet.js";
import { examplesOf } from "./examples.js";
import { scenesOverview } from "./overview.js";
import { FLOWS, SHARED, AUTHORING, type Playbooks } from "./playbooks.js";
import { REPRESENTATIONS, representationOf, type Representation } from "./representations.js";

/** Alternative names for a topic. The device and 3D representations are also called by their layer names. */
const ALIASES: Readonly<Record<string, string>> = {
  illustration: "scenes.device",
  "scenes.plot": "scenes.graph",
  "scenes.network": "scenes.structure",
  space3d: "scenes.space",
};

export const GUIDE_TOPICS: readonly string[] = [
  "session",
  "scenes",
  ...MODE_NAMES.map((mode) => `mode.${mode}`),
  ...SHARED,
  ...AUTHORING,
  ...REPRESENTATIONS.map((rep) => `scenes.${rep.id}`),
  ...allPrimitives().map((entry) => `primitive.${entry.type}`),
  ...FLOWS,
  ...Object.keys(ALIASES),
];

export interface GuideDeps {
  readonly playbooks: Playbooks;
  readonly library: ReadonlyMap<string, LibraryScene>;
}

/** The library scenes of one representation, offered before composing. */
const libraryOf = (rep: Representation, library: ReadonlyMap<string, LibraryScene>): string[] => {
  const found = [...library.values()].filter((scene) => scene.representation === rep.id);
  if (found.length === 0) return [];
  return [
    "Ready in the library (aporia_show scene=<id> shows it with no composing):",
    ...found.map((scene) => `- \`${scene.id}\`: ${scene.title}`),
    "",
  ];
};

/** The complete examples of a representation, as specs aporia_show accepts as they are. */
const examplesText = (rep: Representation): string[] =>
  examplesOf(rep.id).flatMap((example) => [
    `API example (${example.topic}); accepted as written. Adapt its composition to the current evidence, not just its labels:`,
    "",
    "```json",
    JSON.stringify(example.spec),
    "```",
    "",
  ]);

const representationText = (
  rep: Representation,
  library: ReadonlyMap<string, LibraryScene>,
): string =>
  [
    `# ${rep.title} (scenes.${rep.id}, layer ${String(rep.layer)})`,
    "",
    `When: ${rep.when}`,
    "",
    ...rep.rules.map((rule) => `- ${rule}`),
    "",
    ...libraryOf(rep, library),
    ...examplesText(rep),
    "Primitives (from the catalog; `?` marks an optional field):",
    ...cheatSheet(rep.primitives),
  ].join("\n");

function methodGuide(name: string, deps: GuideDeps): string | undefined {
  if (name === "session")
    return ["# Session policy", START, ...toolTable(), ...RULES.map((rule) => `- ${rule}`)].join(
      "\n\n",
    );
  const mode = MODE_NAMES.find((mode) => name === `mode.${mode}`);
  if (mode !== undefined) return deps.playbooks.mode(mode);
  const shared = [...SHARED, ...AUTHORING].find((section) => section === name);
  if (shared !== undefined) return deps.playbooks.shared(shared);
  return undefined;
}

/** The guide text for a topic, or undefined when there is no such topic. */
export function guideTopic(topic: string, deps: GuideDeps): string | undefined {
  const name = ALIASES[topic] ?? topic;
  const method = methodGuide(name, deps);
  if (method !== undefined) return method;
  if (name === "scenes") return scenesOverview(deps.library);
  const primitive = /^primitive\.(.+)$/.exec(name)?.[1];
  if (primitive !== undefined) return primitiveText(primitive);
  const scene = /^scenes\.(.+)$/.exec(name)?.[1];
  if (scene !== undefined) {
    const rep = representationOf(scene);
    return rep === undefined ? undefined : representationText(rep, deps.library);
  }
  return deps.playbooks.flow(name);
}

/** Targeted, complete catalog metadata, without truncating nested authoring fields. */
function primitiveText(type: string): string | undefined {
  const entry = primitiveEntry(type);
  if (!entry) return undefined;
  return [
    `# Primitive ${entry.type}`,
    ...REPRESENTATIONS.filter((rep) => rep.primitives.includes(entry.type)).map(
      (rep) => `Used in scenes.${rep.id} (${rep.title}): ${rep.when}`,
    ),
    "Catalog metadata: property descriptions, nested schemas, bindings and examples. This is not a complete scene spec; place an instance under primitives and follow its frame requirements.",
    "```json",
    JSON.stringify(entry.meta, null, 2),
    "```",
  ].join("\n");
}
