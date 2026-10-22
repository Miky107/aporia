// aporia_guide: one topic per call, so the assistant reads only what the moment needs.
import type { LibraryScene } from "../scenes/library.js";
import { cheatSheet } from "./cheat-sheet.js";
import { FLOWS, type Playbooks } from "./playbooks.js";
import {
  GENERAL_RULES,
  REPRESENTATIONS,
  representationOf,
  type Representation,
} from "./representations.js";

/** Alternative names for a topic. The device and 3D representations are also called by their layer names. */
const ALIASES: Readonly<Record<string, string>> = {
  illustration: "scenes.device",
  space3d: "scenes.space",
};

export const GUIDE_TOPICS: readonly string[] = [
  "scenes",
  ...REPRESENTATIONS.map((rep) => `scenes.${rep.id}`),
  ...FLOWS,
  ...Object.keys(ALIASES),
];

export interface GuideDeps {
  readonly playbooks: Playbooks;
  readonly library: ReadonlyMap<string, LibraryScene>;
}

const scenesOverview = (): string =>
  [
    "# Scenes: how to choose the representation",
    "",
    "Choose by what must be understood, not by the topic. General rules:",
    ...GENERAL_RULES.map((rule) => `- ${rule}`),
    "",
    "| Representation | Layer | When |",
    "| --- | --- | --- |",
    ...REPRESENTATIONS.map(
      (rep) => `| \`${rep.id}\` ${rep.title} | ${String(rep.layer)} | ${rep.when} |`,
    ),
    "| — | — | Nothing visual helps: no figure. |",
    "",
    'Detail for one representation: aporia_guide(topic="scenes.<representation>").',
  ].join("\n");

const examplesOf = (rep: Representation, library: ReadonlyMap<string, LibraryScene>): string[] => {
  const found = [...library.values()].filter((scene) => scene.representation === rep.id);
  if (found.length === 0)
    return ["Validated examples: none yet; build the figure from the schema."];
  return [
    "Validated examples (scene=<id> in aporia_show):",
    ...found.map((scene) => `- \`${scene.id}\`: ${scene.title}`),
  ];
};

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
    "Primitives (from the catalog):",
    ...cheatSheet(rep.primitives),
    "",
    ...examplesOf(rep, library),
  ].join("\n");

/** The guide text for a topic, or undefined when there is no such topic. */
export function guideTopic(topic: string, deps: GuideDeps): string | undefined {
  const name = ALIASES[topic] ?? topic;
  if (name === "scenes") return scenesOverview();
  const scene = /^scenes\.(.+)$/.exec(name)?.[1];
  if (scene !== undefined) {
    const rep = representationOf(scene);
    return rep === undefined ? undefined : representationText(rep, deps.library);
  }
  return deps.playbooks.flow(name);
}
