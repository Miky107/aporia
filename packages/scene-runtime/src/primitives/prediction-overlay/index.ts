import type { PrimitiveDef } from "../types.js";
import { derivePrediction } from "./derive.js";
import { describePrediction } from "./describe.js";
import { renderPrediction } from "./render.js";

export const predictionOverlay: PrimitiveDef = {
  phase: 3,
  render: renderPrediction,
  derive: derivePrediction,
  describe: describePrediction,
};
