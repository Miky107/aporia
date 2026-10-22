// What the model is told about the figure (docs/UX.md §5), invisibly: what the person did and what the figure shows.
// Readouts that answer the open question stay out until the figure is revealed.
import type { Readout, TrailStep } from "../../../src/shared/types.js";
import { isRevealed, type FigureModel } from "../state/machine.js";

export interface ContextInput {
  readonly model: FigureModel;
  readonly readouts: readonly Readout[];
  readonly a11yText: string;
  /** The state the agent asked the view to show (aporia_show set and focus), in words. */
  readonly shown?: string;
  readonly selected?: string;
  readonly degraded?: string;
}

/** Trail steps shown to the model; the latest ones. */
export const CONTEXT_TRAIL = 8;

const fmt = (v: unknown): string =>
  typeof v === "number" ? String(Math.round(v * 100) / 100) : JSON.stringify(v);

export const trailText = (trail: readonly TrailStep[]): string =>
  trail
    .slice(-CONTEXT_TRAIL)
    .map((s) => `${s.control} ${fmt(s.value)}`)
    .join(" → ");

export const readoutText = (readouts: readonly Readout[]): string =>
  readouts
    .map((r) => `${r.label} = ${String(r.value)}${r.unit ? ` ${r.unit}` : ""} (${r.provenance})`)
    .join("; ");

/** The first line: which figure, its state, and whether a newer version exists. O(1). */
function headLine(model: FigureModel): string {
  const ref = model.ref;
  const head = ref
    ? `Fig. ${String(ref.figure)} · v${String(ref.version)} · ${model.title}`
    : model.title;
  const newer = model.newerVersion
    ? ` (older version; current is v${String(model.newerVersion)})`
    : "";
  return `${head}. State: ${model.phase}${newer}.`;
}

/** What the person did and committed to. O(trail). */
function personLines(model: FigureModel, revealed: boolean): (string | false | undefined)[] {
  return [
    model.question && !revealed && `Open question: ${model.question}`,
    model.prediction && `The person's prediction: ${model.prediction.label}.`,
    model.trail.length > 0 && `What they did: ${trailText(model.trail)}.`,
  ];
}

/** Lines of the context, each present only when it says something. O(trail + readouts). */
export function contextLines(input: ContextInput): string[] {
  const { model } = input;
  const revealed = isRevealed(model);
  const lines: readonly (string | false | undefined)[] = [
    headLine(model),
    ...personLines(model, revealed),
    input.shown && `Shown as you asked: ${input.shown}.`,
    revealed && input.readouts.length > 0 && `Readouts: ${readoutText(input.readouts)}.`,
    input.selected && `Tapped part: ${input.selected}.`,
    input.degraded && `Degraded view: ${input.degraded}.`,
    input.a11yText && `What it shows: ${input.a11yText}`,
  ];
  return lines.filter((l): l is string => typeof l === "string" && l.length > 0);
}

export const contextText = (input: ContextInput): string => contextLines(input).join("\n");
