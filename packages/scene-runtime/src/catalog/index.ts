import type { Catalog } from "@aporia/core";
import { CATALOG_RULES, PRIMITIVES } from "@aporia/core/generated";

export { TEMPLATES, SceneSpecSchema } from "@aporia/core/generated";
export { CATALOG_RULES, PRIMITIVES };
export const catalog: Catalog = { rules: CATALOG_RULES.rules, primitives: PRIMITIVES };

/** Tone name -> hex, from contracts/schemas/primitives/_catalog.yaml. */
export const TONES = CATALOG_RULES.tones;

export const FONTS = {
  ui: `${CATALOG_RULES.fonts.ui ?? "Manrope"}, system-ui, sans-serif`,
  mono: `${CATALOG_RULES.fonts.mono ?? "JetBrains Mono"}, ui-monospace, monospace`,
} as const;
