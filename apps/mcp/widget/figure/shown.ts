// The state the server asks the view to draw: the param values of a narrated step (`set`), the parts
// to highlight (`focus`), and, once revealed, the person's numeric prediction on a spec that has a `prediction` param so
// its prediction-overlay draws it. Pure, so the shell only applies what these return.
import type { ShowMeta } from "../../src/shared/types.js";

type Numbers = Readonly<Record<string, number>>;

/** The person's prediction as a param value: only once revealed, numeric, and on a spec that takes it. O(1). */
export function predictionParam(meta: ShowMeta, known: Numbers): Record<string, number> {
  const value = meta.prediction?.value;
  const drawn =
    meta.state === "exploring" &&
    "prediction" in known &&
    typeof value === "number" &&
    Number.isFinite(value);
  return drawn ? { prediction: value } : {};
}

/** The agent's `set`, known params only. O(set). */
export const setParams = (meta: ShowMeta, known: Numbers): Record<string, number> =>
  Object.fromEntries(Object.entries(meta.set ?? {}).filter(([name]) => name in known));

/** The params to apply over the restored trail: the drawn prediction, then the agent's `set`, known params only. O(set). */
export const shownParams = (meta: ShowMeta, known: Numbers): Record<string, number> => ({
  ...predictionParam(meta, known),
  ...setParams(meta, known),
});

/** What the view last applied of the asked state, so a live update re-applies only what changed. */
export interface Applied {
  readonly presentationRevision?: number;
  readonly presentation?: string;
  readonly view?: string;
  readonly phase: string;
  readonly set: string;
  readonly focus: string;
}

export const NOTHING_APPLIED: Applied = { phase: "", set: "", focus: "" };

/** The asked state of `meta` as comparable keys. O(set + focus). */
export const appliedOf = (meta: ShowMeta): Applied => ({
  presentationRevision: meta.presentationRevision ?? 0,
  presentation: meta.presentation ?? "",
  view: JSON.stringify(meta.view ?? {}),
  phase: meta.state,
  set: JSON.stringify(meta.set ?? {}),
  focus: JSON.stringify(meta.focus ?? []),
});

/**
 * The params a live update must apply: the prediction when the phase changed, the agent's set when it changed. The
 * person's own values stay otherwise. O(set).
 */
export function changedParams(
  meta: ShowMeta,
  known: Numbers,
  before: Applied,
): Record<string, number> {
  const now = appliedOf(meta);
  return {
    ...(now.phase === before.phase ? {} : predictionParam(meta, known)),
    ...(now.set === before.set ? {} : setParams(meta, known)),
  };
}

/** The ids to highlight; empty when the agent asked for none. O(1). */
export const shownFocus = (meta: ShowMeta | undefined): readonly string[] => meta?.focus ?? [];

/** The shown state in words for the model context, e.g. "set angle = 30; focus lever.beam". Empty when there is none. */
export function shownText(meta: ShowMeta | undefined): string {
  const set = Object.entries(meta?.set ?? {}).map(([k, v]) => `${k} = ${String(v)}`);
  const focus = shownFocus(meta);
  return [
    ...(set.length === 0 ? [] : [`set ${set.join(", ")}`]),
    ...(focus.length === 0 ? [] : [`focus ${focus.join(", ")}`]),
  ].join("; ");
}
