// What the model is told about the figure on screen: the figure, what the person did, and what they see.
import type { FigureSession } from "../session.js";
import type { FigureModel } from "../state/machine.js";
import { contractReadouts, type ReadoutRow } from "../view/readouts.js";
import { contextText } from "./context-text.js";

export interface FigureContextInput {
  readonly model: FigureModel;
  readonly session: FigureSession | undefined;
  readonly rows: readonly ReadoutRow[];
  readonly tourStep: string | undefined;
  readonly selected: string | undefined;
}

/** The context text of the painted figure. Empty before the figure paints. O(readouts). */
export function figureContext(v: FigureContextInput): string {
  const { model, session: s } = v;
  if (!model.ref || !s) return "";
  const d = s.scene.instance.degradation;
  return contextText({
    model,
    readouts: contractReadouts(v.rows),
    a11yText: s.scene.instance.a11yText,
    ...(v.tourStep ? { tourStep: v.tourStep } : {}),
    ...(v.selected ? { selected: v.selected } : {}),
    ...(d.rung === "none" ? {} : { degraded: d.reasons.join("; ") }),
  });
}
