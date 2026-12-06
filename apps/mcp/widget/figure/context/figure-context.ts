// What the model is told about the figure on screen: the figure, what the person did, and what they see.
import type { FigureSession } from "../session.js";
import type { FigureModel } from "../state/machine.js";
import { contractReadouts, type ReadoutRow } from "../view/readouts.js";
import { contextText } from "./context-text.js";

export interface FigureContextInput {
  readonly renderFailure?: string | undefined;
  readonly model: FigureModel;
  readonly session: FigureSession | undefined;
  readonly rows: readonly ReadoutRow[];
  readonly shown: string | undefined;
  readonly selected: string | undefined;
}

/** The context text of the painted figure. Empty before the figure paints, and for a card a newer one superseded (it must not speak for the live figure). O(readouts). */
export function figureContext(v: FigureContextInput): string {
  const { model, session: s } = v;
  if (!model.ref || !s || model.superseded === true) return "";
  const d = s.scene.instance.degradation;
  const text = contextText({
    model,
    readouts: contractReadouts(v.rows),
    a11yText: s.scene.instance.a11yText,
    ...(v.shown ? { shown: v.shown } : {}),
    ...(v.selected ? { selected: v.selected } : {}),
    ...(d.rung === "none" ? {} : { degraded: d.reasons.join("; ") }),
  });
  return v.renderFailure
    ? `${text}\nThe requested update failed to render; the previous figure remains visible. ${v.renderFailure}`
    : text;
}
