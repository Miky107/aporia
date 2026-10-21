import type { CatalogRules, PrimitiveFamily, PrimitiveMeta } from "../contracts.js";

/** The part of a primitive contract the composition rules need; `PrimitiveMeta` satisfies it. */
export type PrimitiveInfo = Pick<PrimitiveMeta, "family" | "frames" | "bindable"> & {
  readonly factual?: readonly string[];
} & {
  readonly props: Readonly<Record<string, unknown>>;
};

/**
 * Injected catalog. Build it from the generated contracts as
 * `{ rules: CATALOG_RULES.rules, primitives: PRIMITIVES }` (or from YAML in tests).
 */
export interface Catalog {
  readonly rules: CatalogRules["rules"];
  readonly primitives: Readonly<Record<string, PrimitiveInfo>>;
}

export function primitiveInfo(catalog: Catalog, type: string): PrimitiveInfo | undefined {
  return Object.hasOwn(catalog.primitives, type) ? catalog.primitives[type] : undefined;
}

export const familyOf = (catalog: Catalog, type: string): PrimitiveFamily | undefined =>
  primitiveInfo(catalog, type)?.family;
