// Figure lifecycle (docs/UX.md §4) as a pure reducer. Phases follow the server's FigureState; "older" and "degraded"
// are overlays: an older version is read-only in any phase, and a degraded figure still predicts and explores.
// "predicted" is a beat: the person's mark shows, then the shell sends `reveal` and the figure explores.
import type {
  FigureRef,
  FigureStateResult,
  Prediction,
  ShowMeta,
  TrailStep,
} from "../../../src/shared/types.js";

export type Phase = "loading" | "question" | "predicted" | "exploring" | "error";

/** A prediction the person is composing on the figure, not yet committed. */
export interface Draft {
  readonly kind: Prediction["kind"];
  readonly value: unknown;
  readonly label: string;
}

export interface FigureModel {
  readonly phase: Phase;
  readonly ref?: FigureRef;
  readonly meta?: ShowMeta;
  readonly title: string;
  readonly question?: string;
  readonly newerVersion?: number;
  readonly draft?: Draft;
  readonly prediction?: Prediction;
  readonly truth?: unknown;
  readonly committing: boolean;
  readonly degraded?: string;
  readonly notice?: string;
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
  | { readonly type: "draft"; readonly draft: Draft | undefined }
  | { readonly type: "commit" }
  | { readonly type: "committed"; readonly prediction: Prediction; readonly truth: unknown }
  | { readonly type: "commitFailed"; readonly notice: string }
  | { readonly type: "reveal" }
  | { readonly type: "moved"; readonly step: TrailStep }
  | { readonly type: "degrade"; readonly reason: string }
  | { readonly type: "fail"; readonly notice: string };

export const INITIAL: FigureModel = { phase: "loading", title: "", committing: false, trail: [] };

/** Trail steps kept for context and persistence; older ones are dropped. */
export const TRAIL_LIMIT = 24;

const refOf = (m: ShowMeta): FigureRef => ({
  project: m.project,
  figure: m.figure,
  version: m.version,
});

type ShowEvent = Extract<FigureEvent, { type: "show" }>;

/** The show event of a `figure_show` or `figure_state` result. O(1). */
export const showOf = (s: FigureStateResult): ShowEvent => ({
  type: "show",
  meta: s,
  title: s.title,
  ...(s.question === undefined ? {} : { question: s.question }),
  ...(s.newerVersion === undefined ? {} : { newerVersion: s.newerVersion }),
});

/** What a show keeps from the model when it shows the same figure version again (a refresh, a host re-render). O(1). */
function carried(model: FigureModel, e: ShowEvent): Partial<FigureModel> {
  const ref = model.ref;
  if (
    ref?.project !== e.meta.project ||
    ref.figure !== e.meta.figure ||
    ref.version !== e.meta.version
  )
    return {};
  return {
    ...(model.draft && e.meta.state === "question" ? { draft: model.draft } : {}),
    ...(model.degraded === undefined ? {} : { degraded: model.degraded }),
    ...(model.truth === undefined ? {} : { truth: model.truth }),
  };
}

function show(model: FigureModel, e: ShowEvent): FigureModel {
  return {
    phase: e.meta.state,
    ref: refOf(e.meta),
    meta: e.meta,
    title: e.title,
    committing: false,
    trail: e.meta.trail,
    ...(e.question === undefined ? {} : { question: e.question }),
    ...(e.newerVersion === undefined ? {} : { newerVersion: e.newerVersion }),
    ...(e.meta.prediction ? { prediction: e.meta.prediction } : {}),
    ...carried(model, e),
  };
}

function withoutDraft(model: FigureModel): FigureModel {
  const copy: { -readonly [K in keyof FigureModel]: FigureModel[K] } = { ...model };
  delete copy.draft;
  return copy;
}

const HANDLERS: {
  readonly [K in FigureEvent["type"]]: (
    m: FigureModel,
    e: Extract<FigureEvent, { type: K }>,
  ) => FigureModel;
} = {
  loading: () => INITIAL,
  show,
  draft: (m, e) =>
    m.phase !== "question" || isReadOnly(m)
      ? m
      : e.draft
        ? { ...m, draft: e.draft }
        : withoutDraft(m),
  commit: (m) => (canCommit(m) ? { ...m, committing: true } : m),
  committed: (m, e) => ({
    ...withoutDraft(m),
    phase: "predicted",
    committing: false,
    prediction: e.prediction,
    truth: e.truth,
  }),
  commitFailed: (m, e) => ({ ...m, committing: false, notice: e.notice }),
  reveal: (m) => (m.phase === "predicted" ? { ...m, phase: "exploring" } : m),
  moved: (m, e) => ({ ...m, trail: [...m.trail, e.step].slice(-TRAIL_LIMIT) }),
  degrade: (m, e) => ({ ...m, degraded: e.reason }),
  fail: (m, e) => ({ ...m, phase: "error", notice: e.notice }),
};

export function reduce(model: FigureModel, event: FigureEvent): FigureModel {
  const handler = HANDLERS[event.type] as (m: FigureModel, e: FigureEvent) => FigureModel;
  return handler(model, event);
}

/** An older version is read-only: no prediction, no controls that persist. */
export const isReadOnly = (m: FigureModel): boolean => m.newerVersion !== undefined;

/** The truth is visible: explored, or the figure never had a question. */
export const isRevealed = (m: FigureModel): boolean => m.phase === "exploring";

export const canCommit = (m: FigureModel): boolean =>
  m.phase === "question" && !m.committing && m.draft !== undefined && !isReadOnly(m);

/** What the shell shows and allows in a model; the views read only this. */
export interface ShellFlags {
  readonly skeleton: boolean;
  readonly controlsLocked: boolean;
  /** Why the controls are locked, when the person can do something about it or should wait for it. */
  readonly lockHint: "widget.locked" | "widget.lockedReveal" | undefined;
  readonly showFix: boolean;
  readonly fixEnabled: boolean;
  readonly showPredict: boolean;
  readonly showPredictionMark: boolean;
  readonly olderNotice: boolean;
}

const LOCK_HINTS: Readonly<Partial<Record<Phase, ShellFlags["lockHint"]>>> = {
  question: "widget.locked",
  predicted: "widget.lockedReveal",
};

export function flagsOf(m: FigureModel): ShellFlags {
  const asking = m.phase === "question" && !isReadOnly(m);
  return {
    skeleton: m.phase === "loading",
    controlsLocked: !isRevealed(m),
    lockHint: isReadOnly(m) ? undefined : LOCK_HINTS[m.phase],
    showFix: asking,
    fixEnabled: canCommit(m),
    showPredict: asking,
    showPredictionMark: m.prediction !== undefined && m.phase !== "question",
    olderNotice: isReadOnly(m),
  };
}
