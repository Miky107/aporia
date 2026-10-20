// Boundary types come from the generated contracts (`pnpm contracts:build`). Types, plus the SceneSpec zod
// schema used to validate composed figures. If `generated/` is ever absent, replace these with `ports/` mirrors
// (`// TODO(contracts): replace with generated`).
export type { CatalogRules, PrimitiveFamily, PrimitiveMeta, PrimitiveType } from "../generated/primitives.js";
export type { SceneSpec } from "../generated/schemas.js";
export type { JsonValue } from "../generated/common.js";
export { SceneSpecSchema } from "../generated/schemas.js";
export { PRIMITIVE_PROPS_SCHEMAS } from "../generated/primitives.js";
