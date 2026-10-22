import { isRecord } from "./props/read.js";
import { preloadRenderers } from "./renderers.js";
import { createSceneInstance, displayProblems } from "./scene/index.js";
import type {
  DisplayCheckOptions,
  DisplayProblem,
  RenderOptions,
  RenderResult,
} from "./scene/index.js";

export type { RenderOptions, RenderResult } from "./scene/index.js";

/**
 * Renders a SceneSpec to a virtual SVG tree with its alt text and derived values.
 * Never throws: failures walk the ADR-028 ladder (primitive fallback, table, text) and report the rung used.
 * Renderers not loaded yet count as failed; call `renderSceneAsync` (or `preloadRenderers` first) where they may be missing.
 * It is the first paint of a `SceneInstance`, so it costs O(primitives + samples).
 */
export function renderScene(input: unknown, options: RenderOptions = {}): RenderResult {
  const { tree, derived, a11yText, degradation, live, externals } = createSceneInstance(
    input,
    options,
  );
  return { tree, derived, a11yText, degradation, live, externals };
}

/** The primitive types a spec names, read before validation. Unknown types are ignored by the loader. O(primitives). */
function typesOf(input: unknown): string[] {
  const primitives: readonly unknown[] =
    isRecord(input) && Array.isArray(input["primitives"]) ? input["primitives"] : [];
  return primitives.flatMap((p) =>
    isRecord(p) && typeof p["type"] === "string" ? [p["type"]] : [],
  );
}

/**
 * `renderScene` after loading the renderers the spec needs: its primitive types and their degradation targets.
 * This is the entry for environments where renderers load lazily (the browser). Never rejects.
 */
export async function renderSceneAsync(
  input: unknown,
  options: RenderOptions = {},
): Promise<RenderResult> {
  await preloadRenderers(typesOf(input));
  return renderScene(input, options);
}

/** `displayProblems` after loading the renderers the spec needs: the display gate for the browser. Never rejects. */
export async function displayProblemsAsync(
  input: unknown,
  options: DisplayCheckOptions = {},
): Promise<DisplayProblem[]> {
  await preloadRenderers(typesOf(input));
  return displayProblems(input, options);
}
