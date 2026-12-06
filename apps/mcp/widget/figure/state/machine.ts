// Figure lifecycle as a pure reducer. The phase is the server's FigureState: `question` and `predicted`
// both draw the figure without its answer (the prediction arrives from chat), `exploring` is the revealed figure. The view
// shows no badge for any of them; the phase only decides what is drawn and what the person may touch. "older" and
// "degraded" are overlays: an older version is never saved over, and a degraded figure still explores.
import type {
  FigureRef,
  FigureStateResult,
  Prediction,
  ShowMeta,
  TrailStep,
} from "../../../src/shared/types.js";

export type Phase = "loading" | "question" | "predicted" | "exploring" | "error";

export interface FigureModel {
  readonly phase: Phase;
  readonly ref?: FigureRef;
  readonly meta?: ShowMeta;
  readonly title: string;
  /** The open question, told to the model as context only; the view never writes it. */
  readonly question?: string;
  readonly newerVersion?: number;
  readonly prediction?: Prediction;
  readonly degraded?: string;
  readonly trail: readonly TrailStep[];
}

export type FigureEvent =
  | { readonly type: "loading" }
  | {
      readonly type: "show";
      readonly meta: ShowMeta;
      readonly title: string;
      readonly question?: string;
      readonly newerVersion?: number;
    }
  | {
      readonly type: "live";
      readonly meta: ShowMeta;
      readonly title: string;
      readonly question?: string;
      readonly newerVersion?: number;
    }
  | { readonly type: "moved"; readonly step: TrailStep }
  | { readonly type: "degrade"; readonly reason: string }
  | { readonly type: "fail" };

export const INITIAL: FigureModel = { phase: "loading", title: "", trail: [] };

/** Trail steps kept for context and persistence; older ones are dropped. */
export const TRAIL_LIMIT = 24;

const refOf = (m: ShowMeta): FigureRef => ({
  project: m.project,
  figure: m.figure,
  version: m.version,
});

type ShowEvent = Extract<FigureEvent, { type: "show" }>;

/** The show event of an `aporia_show` or `figure_state` result. O(1). */
export const showOf = (s: FigureStateResult): ShowEvent => ({
  type: "show",
  meta: s,
  title: s.title,
  ...(s.question === undefined ? {} : { question: s.question }),
  ...(s.newerVersion === undefined ? {} : { newerVersion: s.newerVersion }),
});

/** The same state arriving from the live poll (decision 003: one live figure, updated in place and kept live by polling): it keeps the trail the person built on this version. */
export const liveOf = (s: FigureStateResult): Extract<FigureEvent, { type: "live" }> => ({
  ...showOf(s),
  type: "live",
});

const sameVersion = (ref: FigureRef | undefined, m: ShowMeta): boolean =>
  ref?.project === m.project && ref.figure === m.figure && ref.version === m.version;

function show(model: FigureModel, e: ShowEvent): FigureModel {
  const degraded = sameVersion(model.ref, e.meta) ? model.degraded : undefined;
  return {
    phase: e.meta.state,
    ref: refOf(e.meta),
    meta: e.meta,
    title: e.title,
    trail: e.meta.trail,
    ...(e.question === undefined ? {} : { question: e.question }),
    ...(e.newerVersion === undefined ? {} : { newerVersion: e.newerVersion }),
    ...(e.meta.prediction ? { prediction: e.meta.prediction } : {}),
    ...(degraded === undefined ? {} : { degraded }),
  };
}

const HANDLERS: {
  readonly [K in FigureEvent["type"]]: (
    m: FigureModel,
    e: Extract<FigureEvent, { type: K }>,
  ) => FigureModel;
} = {
  loading: () => INITIAL,
  show,
  live: (m, e) => ({
    ...show(m, { ...e, type: "show" }),
    trail: sameVersion(m.ref, e.meta) ? m.trail : e.meta.trail,
  }),
  moved: (m, e) => ({ ...m, trail: [...m.trail, e.step].slice(-TRAIL_LIMIT) }),
  degrade: (m, e) => ({ ...m, degraded: e.reason }),
  fail: (m) => ({ ...m, phase: "error" }),
};

export function reduce(model: FigureModel, event: FigureEvent): FigureModel {
  const handler = HANDLERS[event.type] as (m: FigureModel, e: FigureEvent) => FigureModel;
  return handler(model, event);
}

/** An older version is never saved over. */
export const isReadOnly = (m: FigureModel): boolean => m.newerVersion !== undefined;

/** The answer is drawn: revealed, or the figure never had a question. */
export const isRevealed = (m: FigureModel): boolean => m.phase === "exploring";

/** What the shell shows and allows in a model; the views read only this. */
export interface ShellFlags {
  readonly skeleton: boolean;
  /** The object's own controls and taps: only once nothing they could show is still a secret. */
  readonly interactive: boolean;
  readonly olderNotice: boolean;
}

export const flagsOf = (m: FigureModel): ShellFlags => ({
  skeleton: m.phase === "loading",
  interactive: isRevealed(m),
  olderNotice: isReadOnly(m),
});
