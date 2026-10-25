import { preloadRenderers, renderScene } from "@aporia/scene-runtime";
import type { StageDrawing } from "./types.js";
/** Reuse the existing renderers while resolving each frame's current scope and locale. */
export async function nativePrimitive(
  primitive: Readonly<Record<string, unknown>>,
): Promise<StageDrawing> {
  await preloadRenderers([String(primitive["type"])]);
  return {
    render: (context) => {
      const spec = {
        version: "2",
        model: {
          kind: "custom",
          params: context.params,
          data: { events: [] },
          checks: [{ structure: "ordered" }],
        },
        primitives: [primitive],
      };
      const result = renderScene(spec, {
        params: context.params,
        locale: context.locale,
        ...(context.messages ? { messages: context.messages } : {}),
        width: context.width,
        height: context.height,
        revealed: ["prediction", "answer"],
      });
      if (result.degradation.rung !== "none" || result.externals.length)
        throw new Error(
          `stage primitive requires a valid native SVG renderer: ${JSON.stringify(result.degradation)}`,
        );
      return {
        ...result.tree,
        attrs: { fill: "currentColor", stroke: "none", "stroke-width": 1, ...result.tree.attrs },
      };
    },
  };
}
