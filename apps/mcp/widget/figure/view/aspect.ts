// The shape of the one drawing that fills the canvas, read from the spec, so the stage is as tall as that drawing needs.
import { isRecord, listAt, num, recordAt, str, type Rec } from "../../shared/read.js";

/** A drawing's width / height, plus the pixels scene-runtime keeps around it across and down. */
export interface Aspect {
  readonly ratio: number;
  readonly padX: number;
  readonly padY: number;
}

/** Annotation primitives draw over another one and take no area of their own. */
const OVERLAYS: ReadonlySet<string> = new Set([
  "label-readout",
  "highlight",
  "callouts",
  "prediction-overlay",
  "sketch-layer",
]);
/** An illustration's margin on both sides (12 px each), and the band its caption keeps below the drawing. */
const MARGINS = 24;
const CAPTION_BAND = 22;
/** The sandbox contract's default width / height. */
const SANDBOX_ASPECT = 1.5;

const positive = (v: unknown): number | undefined => {
  const n = num(v);
  return n !== undefined && n > 0 ? n : undefined;
};

/** O(1) The aspect of one area-taking primitive; undefined for a type whose shape follows the canvas. */
function drawingAspect(p: Rec): Aspect | undefined {
  if (p["type"] === "sandbox" || p["type"] === "stage")
    return { ratio: positive(p["aspect"]) ?? SANDBOX_ASPECT, padX: 0, padY: 0 };
  if (p["type"] !== "illustration" || !Array.isArray(p["viewBox"])) return undefined;
  const [w, h] = (p["viewBox"] as unknown[]).map(positive);
  if (w === undefined || h === undefined) return undefined;
  const caption = (str(p["caption"]) ?? "") === "" ? 0 : CAPTION_BAND;
  return { ratio: w / h, padX: MARGINS, padY: MARGINS + caption };
}

/**
 * O(primitives) The aspect of the scene's drawing when exactly one illustration or sandbox takes the canvas (overlays
 * aside, no split layout); undefined otherwise, and the stage then keeps its width-based height.
 */
export function aspectOf(spec: unknown): Aspect | undefined {
  if (listAt(recordAt(spec, "layout"), "regions").length > 1) return undefined;
  const areas = listAt(spec, "primitives").filter(
    (p): p is Rec => isRecord(p) && !OVERLAYS.has(str(p["type"]) ?? ""),
  );
  const only = areas.length === 1 ? areas[0] : undefined;
  return only && drawingAspect(only);
}
