import { createSceneInstance } from "./scene/index.js";
import type { RenderOptions, RenderResult } from "./scene/index.js";

export type { RenderOptions, RenderResult } from "./scene/index.js";

/**
 * Renders a SceneSpec to a virtual SVG tree with its alt text and derived values.
 * Never throws: failures walk the ADR-028 ladder (primitive fallback, table, text) and report the rung used.
 * It is the first paint of a `SceneInstance`, so it costs O(primitives + samples).
 */
export function renderScene(input: unknown, options: RenderOptions = {}): RenderResult {
  const { tree, derived, a11yText, degradation, live } = createSceneInstance(input, options);
  return { tree, derived, a11yText, degradation, live };
}
