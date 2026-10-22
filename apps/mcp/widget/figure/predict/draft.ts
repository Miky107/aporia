// Turns what the person did on the figure into a prediction draft with a literal label, and builds the commit call and
// the short first-person message that follows it (docs/UX.md §5).
import type { FigureCommitInput, FigureRef } from "../../../src/shared/types.js";
import type { Translate } from "../../shared/i18n.js";
import type { Affordance, AffordanceOption } from "./affordance.js";
import type { Draft } from "../state/machine.js";

export type Direction = "up" | "down" | "same";
export type Point = readonly [number, number];

const round = (n: number): string => String(Math.round(n * 100) / 100);
const labelOf = (options: readonly AffordanceOption[] | undefined, id: string): string =>
  options?.find((o) => o.id === id)?.label ?? id;

export const valueDraft = (a: Affordance, value: number): Draft => ({
  kind: a.kind,
  value,
  label: a.unit ? `${round(value)} ${a.unit}` : round(value),
});

const DIRECTION_KEY = { up: "widget.up", down: "widget.down", same: "widget.same" } as const;

export const directionDraft = (a: Affordance, d: Direction, t: Translate): Draft => ({
  kind: a.kind,
  value: d,
  label: t(DIRECTION_KEY[d]),
});

export const orderDraft = (a: Affordance, ids: readonly string[]): Draft => ({
  kind: a.kind,
  value: [...ids],
  label: ids.map((id) => labelOf(a.options, id)).join(" → "),
});

/** `targetLabel` names an element tapped on the figure that is not one of the options. */
export const choiceDraft = (a: Affordance, id: string, targetLabel?: string): Draft => ({
  kind: a.kind,
  value: id,
  label: targetLabel ?? labelOf(a.options, id),
});

export const spanDraft = (
  a: Affordance,
  ids: readonly string[],
  labels: readonly string[],
): Draft | undefined =>
  ids.length === 0 ? undefined : { kind: a.kind, value: [...ids], label: labels.join(", ") };

/** Words for a sketched curve: the run of rises and falls, left to right ("goes up, goes down"). */
export function describeSketch(points: readonly Point[], t: Translate): string {
  const runs: string[] = [];
  const ordered = [...points].sort((p, q) => p[0] - q[0]);
  for (let i = 1; i < ordered.length; i += 1) {
    const dy = (ordered[i]?.[1] ?? 0) - (ordered[i - 1]?.[1] ?? 0);
    const word =
      Math.abs(dy) < 0.02 ? t("widget.same") : dy < 0 ? t("widget.up") : t("widget.down");
    if (runs.at(-1) !== word) runs.push(word);
  }
  return runs.join(", ");
}

/** Points are normalised to [0,1]² with y down, as drawn on screen. */
export const sketchDraft = (
  a: Affordance,
  points: readonly Point[],
  t: Translate,
): Draft | undefined =>
  points.length < 2
    ? undefined
    : {
        kind: a.kind,
        value: points.map((p) => [round(p[0]), round(p[1])].map(Number)),
        label: describeSketch(points, t),
      };

export const commitInput = (ref: FigureRef, d: Draft): FigureCommitInput => ({
  project: ref.project,
  figure: ref.figure,
  version: ref.version,
  prediction: { kind: d.kind, value: d.value, label: d.label },
});

/** The short first-person message the host's conversation receives after a commit. */
export const committedMessage = (ref: FigureRef, d: Draft, t: Translate): string =>
  t("widget.committedMessage", { n: ref.figure, label: d.label });
