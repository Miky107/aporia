// The figure on screen as the dev host's server keeps it (decision 003: one live figure, updated in place and kept live by polling): per figure, the display revision, the reveal,
// the agent's set and focus, and the versions an aporia_update patch saved. The toolbar's update buttons and the URL's
// `autoreveal`, `autoset`, `autofocus` and `autopatch` (seconds) change it while the view is open, as aporia_update would.
import { mergePatch } from "../../src/domain/merge-patch.js";
import { calloutTargetsOf, firstRangedParam } from "./demo.js";
import { isRecord, type FigureEntry, type Json } from "./fixtures.js";

export interface LiveFigure {
  readonly rev: number;
  readonly revealed: boolean;
  readonly set?: Readonly<Record<string, number>>;
  readonly focus?: readonly string[];
  /** Versions saved by a patch, after the fixture's own. */
  readonly patched: readonly FigureEntry[];
}

const EMPTY: LiveFigure = { rev: 0, revealed: false, patched: [] };
const figures = new Map<string, LiveFigure>();
const keyOf = (project: string, figure: number): string => `${project}:${String(figure)}`;

/** The figure's live state; a fresh one before any update. */
export const liveOf = (project: string, figure: number): LiveFigure =>
  figures.get(keyOf(project, figure)) ?? EMPTY;

/** Forgets the figure's updates (the page opened it again). */
export function resetLive(project: string, figure: number): void {
  figures.delete(keyOf(project, figure));
}

/** The latest version of a figure: the last patched one, else the fixture's. */
export const latestOf = (base: FigureEntry, live: LiveFigure): FigureEntry =>
  live.patched.at(-1) ?? base;

export type UpdateAction = "reveal" | "set" | "focus" | "patch";
export const UPDATE_ACTIONS: readonly UpdateAction[] = ["reveal", "set", "focus", "patch"];

/** A demo patch: the first ranged param starts at the top of its range, and the title says it is a new version. */
function patchOf(latest: FigureEntry): FigureEntry {
  const param = firstRangedParam(latest.spec);
  const patch: Json = param ? { model: { params: { [param.name]: { init: param.max } } } } : {};
  return {
    ...latest,
    version: latest.version + 1,
    title: `${latest.title} (v${String(latest.version + 1)})`,
    spec: mergePatch(latest.spec, patch),
    added: [],
  };
}

/** A change to the live state; `undefined` clears a field. */
type Change = { readonly [K in keyof LiveFigure]?: LiveFigure[K] | undefined };

const CHANGES: Readonly<Record<UpdateAction, (live: LiveFigure, latest: FigureEntry) => Change>> = {
  reveal: () => ({ revealed: true }),
  set: (_, latest) => {
    const param = firstRangedParam(latest.spec);
    return param ? { set: { [param.name]: Math.round((param.min + param.max) / 2) } } : {};
  },
  focus: (live, latest) => {
    const targets = calloutTargetsOf(latest.spec);
    const at = targets.indexOf(live.focus?.[0] ?? "");
    const next = targets[(at + 1) % Math.max(targets.length, 1)];
    return next === undefined ? {} : { focus: [next] };
  },
  patch: (live, latest) => ({
    patched: [...live.patched, patchOf(latest)],
    set: undefined,
    focus: undefined,
  }),
};

/** Applies one update to the figure and returns what changed, as the server's short text would say it. */
export function updateLive(base: FigureEntry, action: UpdateAction): string {
  const key = keyOf(base.project, base.figure);
  const live = figures.get(key) ?? EMPTY;
  const change = CHANGES[action](live, latestOf(base, live));
  const next = Object.fromEntries(
    Object.entries({ ...live, ...change, rev: live.rev + 1 }).filter(([, v]) => v !== undefined),
  ) as unknown as LiveFigure;
  figures.set(key, next);
  return `Fig. ${String(base.figure)}: ${action} (rev ${String(next.rev)})`;
}

/** The action a request names, if it is one. */
export const actionOf = (body: unknown): UpdateAction | undefined => {
  const action = isRecord(body) ? body["action"] : undefined;
  return UPDATE_ACTIONS.find((a) => a === action);
};
