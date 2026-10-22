// Gallery mode of the dev host (`?gallery=<dir>`): every saved spec in a folder becomes a fixture, so a whole set of
// figures (the specs a real aporia_show accepted, say) can be opened one by one and screenshotted in each theme, width
// and reveal state. A file is `{title, spec}` (what the gallery client saves) or a bare SceneSpec; its name, without
// `.json`, is the case. Specs live in their own project, "gallery", one figure per file, in name order.
import { readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

import { normalizeSpec } from "../../src/scenes/normalize.js";
import { isRecord, type FigureEntry, type Fixture } from "./fixtures.js";

export const GALLERY_PROJECT = "gallery";
/** Fixture ids of gallery cases start with this, so they never collide with the built-in fixtures. */
export const GALLERY_PREFIX = "g:";

export interface Gallery {
  readonly dir: string;
  readonly entries: readonly FigureEntry[];
  readonly fixtures: Readonly<Record<string, Fixture>>;
}

/** O(1) The title and spec of a saved file: `{title, spec}`, else the whole file is the spec, titled by its name. */
export function caseOf(name: string, value: unknown): { title: string; spec: unknown } {
  if (isRecord(value) && isRecord(value["spec"]))
    return {
      title: typeof value["title"] === "string" ? value["title"] : name,
      spec: value["spec"],
    };
  return { title: name, spec: value };
}

/** O(files) The cases of `dir`: one figure each, numbered in name order. A file that is not JSON is skipped. */
export function galleryOf(dir: string, read = readFileSync): Gallery {
  const root = resolve(dir);
  const files = readdirSync(root)
    .filter((f) => f.endsWith(".json") && !["report.json", "sources.json"].includes(f))
    .sort();
  const cases = files.flatMap((file) => {
    try {
      return [
        {
          name: basename(file, ".json"),
          value: JSON.parse(read(join(root, file), "utf8")) as unknown,
        },
      ];
    } catch {
      return [];
    }
  });
  const entries = cases.map(({ name, value }, k): FigureEntry => {
    const { title, spec } = caseOf(name, value);
    return {
      project: GALLERY_PROJECT,
      figure: k + 1,
      version: 1,
      title,
      spec: normalizeSpec(spec),
    };
  });
  const fixtures = Object.fromEntries(
    cases.map(({ name, value }, k) => [
      `${GALLERY_PREFIX}${name}`,
      {
        label: `Gallery: ${name}`,
        project: GALLERY_PROJECT,
        figure: k + 1,
        version: 1,
        ...(isRecord(value) && isRecord(value["after"])
          ? {
              set: Object.fromEntries(
                Object.entries(value["after"]).filter(
                  (entry): entry is [string, number] => typeof entry[1] === "number",
                ),
              ),
            }
          : {}),
      },
    ]),
  );
  return { dir: root, entries, fixtures };
}

/** The galleries the host has opened, by folder; the latest one answers `figure_state` for the gallery project. */
export class Galleries {
  private current: Gallery | undefined;

  /** Opens (again, so edits to the folder show on reload) the gallery of `dir`; undefined without a folder. */
  open(dir: string | null | undefined): Gallery | undefined {
    if (dir === null || dir === undefined || dir === "") return this.current;
    this.current = galleryOf(dir);
    return this.current;
  }

  get entries(): readonly FigureEntry[] {
    return this.current?.entries ?? [];
  }

  get fixtures(): Readonly<Record<string, Fixture>> {
    return this.current?.fixtures ?? {};
  }
}
