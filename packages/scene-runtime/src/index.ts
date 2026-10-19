export { renderScene, type RenderOptions, type RenderResult } from "./render.js";
export { PRIMITIVE_RENDERERS } from "./registry.js";
export { toSvgString, patch, applyPatch, h, type PatchOp, type Path, type VNode, type Attrs } from "./vdom/index.js";
export type { Degradation, Rung } from "./degrade/index.js";
export type { LiveRegion } from "./paint.js";
export type { Derived, PrimitiveDef, RenderCtx, RendererMap } from "./primitives/index.js";
export { RenderError } from "./props/read.js";
