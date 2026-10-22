// Persistence port for projects and figure versions (docs/DESIGN.md §5). Adapters: adapters/fs-store.ts.
import type { FigureVersion, ProjectFile } from "../domain/types.js";

/** Read-modify-write access to one project, held under its lock. */
export interface StoreTx {
  load(): Promise<ProjectFile | undefined>;
  save(project: ProjectFile): Promise<void>;
  loadFigure(figure: number, version: number): Promise<FigureVersion | undefined>;
  saveFigure(version: FigureVersion): Promise<void>;
}

export interface ProjectStore {
  slugs(): Promise<string[]>;
  load(slug: string): Promise<ProjectFile | undefined>;
  loadAll(): Promise<ProjectFile[]>;
  loadFigure(slug: string, figure: number, version: number): Promise<FigureVersion | undefined>;
  /** Runs `work` with the project's lock held: one writer per project at a time, across processes. */
  transact<T>(slug: string, work: (tx: StoreTx) => Promise<T>): Promise<T>;
}

export class StoreError extends Error {}
