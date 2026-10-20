import type { SceneSpec } from "@aporia/core";
import type { Graph } from "../graph/index.js";
import type { SimulationCache } from "../simulation/index.js";
import type { SpecExtensions } from "../spec-extensions.js";
import type { Settings } from "./settings.js";

/** Everything about a valid scene that does not change between updates. */
export interface Compiled {
  readonly spec: SceneSpec;
  readonly ext: SpecExtensions;
  readonly graph: Graph;
  readonly settings: Settings;
  readonly simulations: SimulationCache;
}
