import type { GatedSentence } from "./sentence-gate.js";
import { FIG_MARKER } from "./sentence-gate.js";

export interface FigureRef {
  readonly figNumber: number;
  readonly momentId: string;
}

export interface ResolvedSentence {
  readonly text: string;
  readonly momentRef?: string;
}

export interface MarkerContext {
  /** Figures a marker may name: the new moment and the anchor, by figure number. */
  readonly figures: readonly FigureRef[];
  /** The figure a bare `[[fig]]` refers to: the new moment if any, else the anchor. */
  readonly primary: FigureRef | undefined;
}

/**
 * Resolves `[[fig]]` markers into "Fig. N" with a `momentRef`. An unresolvable marker drops its whole sentence: the tutor
 * never names a figure the learner cannot see (ADR-018 §11), and no replacement line is written in its place.
 */
export function resolveMarkers(
  sentences: readonly GatedSentence[],
  ctx: MarkerContext,
): ResolvedSentence[] {
  const out: ResolvedSentence[] = [];
  for (const s of sentences) {
    if (!s.marker) {
      out.push({ text: s.text });
      continue;
    }
    const n = s.marker.figNumber;
    const ref = n === undefined ? ctx.primary : ctx.figures.find((f) => f.figNumber === n);
    if (!ref) {
      continue;
    }
    out.push({
      text: s.text.replace(new RegExp(FIG_MARKER, "g"), `Fig. ${String(ref.figNumber)}`),
      momentRef: ref.momentId,
    });
  }
  return out;
}
