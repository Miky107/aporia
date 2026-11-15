import { sameReadme } from "./readme-state.js";
// Project store on the filesystem: APORIA_HOME/projects/<slug>/{project.json, README.md, figures/fig-N/vM.json, .lock}.
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { readable } from "../domain/legacy.js";
import { renderReadme } from "../domain/readme.js";
import { isSlug } from "../domain/slug.js";
import type { FigureVersion, ProjectFile } from "../domain/types.js";
import { StoreError, type ProjectStore, type StoreTx } from "../ports/store.js";
import { readJson, writeAtomic } from "./atomic.js";
import { withFileLock } from "./file-lock.js";

const isProjectFile = (value: unknown): value is ProjectFile =>
  typeof value === "object" &&
  value !== null &&
  "schemaVersion" in value &&
  value.schemaVersion === 1 &&
  "nodes" in value &&
  Array.isArray(value.nodes);

const asProject = (value: unknown, slug: string): ProjectFile | undefined => {
  if (value === undefined) return undefined;
  if (!isProjectFile(value)) throw new StoreError(`project.json of ${slug} is not valid`);
  return readable(value);
};

/** Creates a store rooted at `home` (APORIA_HOME). */
export function createFsStore(home: string): ProjectStore {
  const root = join(home, "projects");
  const dirOf = (slug: string): string => {
    if (!isSlug(slug))
      throw new StoreError(`invalid project "${slug}": use the slug that aporia_begin returns`);
    return join(root, slug);
  };
  const figurePath = (slug: string, figure: number, version: number): string =>
    join(dirOf(slug), "figures", `fig-${String(figure)}`, `v${String(version)}.json`);

  const load = async (slug: string): Promise<ProjectFile | undefined> =>
    asProject(await readJson(join(dirOf(slug), "project.json")), slug);
  const loadFigure = async (
    slug: string,
    figure: number,
    version: number,
  ): Promise<FigureVersion | undefined> =>
    (await readJson(figurePath(slug, figure, version))) as FigureVersion | undefined;

  const slugs = () => projectSlugs(root);

  const txFor = (slug: string): StoreTx => {
    let prior: ProjectFile | undefined;
    return {
      load: async () => {
        prior = await load(slug);
        return prior;
      },
      loadFigure: (figure, version) => loadFigure(slug, figure, version),
      save: async (project) => {
        await writeAtomic(
          join(dirOf(slug), "project.json"),
          `${JSON.stringify(project, null, 2)}\n`,
        );
        if (!sameReadme(prior, project))
          await writeAtomic(join(dirOf(slug), "README.md"), renderReadme(readable(project)));
        prior = project;
      },
      saveFigure: (version) =>
        writeAtomic(
          figurePath(slug, version.figure, version.version),
          `${JSON.stringify(version, null, 2)}\n`,
        ),
    };
  };

  return {
    slugs,
    load,
    loadFigure,
    loadAll: () => loadProjects(slugs, load),
    transact: async (slug, work) => {
      const dir = dirOf(slug);
      await mkdir(dir, { recursive: true });
      return withFileLock(join(dir, ".lock"), () => work(txFor(slug)));
    },
  };
}

async function projectSlugs(root: string): Promise<string[]> {
  await mkdir(root, { recursive: true });
  const entries = await readdir(root, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && isSlug(e.name))
    .map((e) => e.name)
    .sort();
}

async function loadProjects(
  slugs: () => Promise<string[]>,
  load: (slug: string) => Promise<ProjectFile | undefined>,
): Promise<ProjectFile[]> {
  const names = await slugs(),
    projects: ProjectFile[] = [];
  for (let offset = 0; offset < names.length; offset += 8) {
    const batch = await Promise.all(names.slice(offset, offset + 8).map(load));
    projects.push(...batch.filter((p): p is ProjectFile => p !== undefined));
  }
  return projects;
}
