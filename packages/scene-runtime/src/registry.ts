import { annotatedText } from "./primitives/annotated-text/index.js";
import { argumentMap } from "./primitives/argument-map/index.js";
import { causalLink } from "./primitives/causal-link/index.js";
import { citationStrip } from "./primitives/citation-strip/index.js";
import { textFrame } from "./primitives/text-frame/index.js";
import { timeline } from "./primitives/timeline/index.js";
import { area } from "./primitives/area/index.js";
import { axes } from "./primitives/axes/index.js";
import { curve } from "./primitives/curve/index.js";
import { labelReadout } from "./primitives/label-readout/index.js";
import { point } from "./primitives/point/index.js";
import { predictionOverlay } from "./primitives/prediction-overlay/index.js";
import { segment } from "./primitives/segment/index.js";
import { table } from "./primitives/table/index.js";
import type { RendererMap } from "./primitives/types.js";

/** Catalog: primitive type -> renderer. Add a primitive by adding one line. */
export const PRIMITIVE_RENDERERS: RendererMap = {
  axes,
  curve,
  area,
  point,
  segment,
  "label-readout": labelReadout,
  "prediction-overlay": predictionOverlay,
  table,
  timeline,
  "text-frame": textFrame,
  "annotated-text": annotatedText,
  "argument-map": argumentMap,
  "citation-strip": citationStrip,
  "causal-link": causalLink,
};
