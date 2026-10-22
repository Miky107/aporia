import type { MaterialName } from "../scene/spec.js";

// Names follow docs/SCENES.md §4.2. Colours are calm, low-saturation bodies; the accent is the only saturated hue and
// coral is reserved for tension.

/** Host tokens a material can follow instead of its own colour. */
export type ThemeToken = "accent" | "tension" | "ink" | "muted";

export interface MaterialPreset {
  readonly light: string;
  readonly dark: string;
  readonly roughness: number;
  readonly metalness: number;
  /** `physical` adds clearcoat / transmission (glass, fluid, wet tissue). */
  readonly kind: "standard" | "physical";
  readonly opacity?: number;
  readonly transmission?: number;
  readonly clearcoat?: number;
  /** Self-light so the object reads as a source (`light`) or stays legible in the dark. */
  readonly emissive?: number;
  readonly token?: ThemeToken;
  /** Drawn as a dashed / see-through reference (the `ghost` position). */
  readonly ghost?: boolean;
}

const solid = (light: string, dark: string, roughness: number, metalness = 0): MaterialPreset => ({
  light,
  dark,
  roughness,
  metalness,
  kind: "standard",
});

const physical = (base: MaterialPreset, extra: Partial<MaterialPreset>): MaterialPreset => ({
  ...base,
  kind: "physical",
  ...extra,
});

/** One preset per schema material: a name missing from the table, or an extra one, fails to compile. */
export const MATERIAL_PRESETS = {
  bone: solid("#eee4d0", "#d9cdb4", 0.62),
  cartilage: physical(solid("#dcefe9", "#b9dcd2", 0.4), { clearcoat: 0.4 }),
  muscle: physical(solid("#e2a38c", "#c98670", 0.55), { clearcoat: 0.25 }),
  ligament: physical(solid("#efe6d2", "#d8ccb0", 0.45), { clearcoat: 0.3 }),
  tissue: physical(solid("#f0c9b8", "#d8ab98", 0.6), { clearcoat: 0.15 }),
  fluid: physical(solid("#a9cdec", "#7fb0d9", 0.08), {
    transmission: 0.55,
    opacity: 0.85,
    clearcoat: 1,
  }),
  membrane: physical(solid("#f3dfe6", "#cdb3bd", 0.5), { opacity: 0.7 }),
  metal: solid("#c9d1d8", "#aeb8c2", 0.32, 0.85),
  steel: solid("#a9b3bd", "#8d99a5", 0.24, 0.95),
  plastic: physical(solid("#e7eaee", "#c4cad1", 0.38), { clearcoat: 0.5 }),
  glass: physical(solid("#e3f2fa", "#c4e1ef", 0.04), {
    transmission: 0.92,
    opacity: 0.6,
    clearcoat: 1,
  }),
  wood: solid("#c8a77c", "#a88a62", 0.72),
  concrete: solid("#c9c6c0", "#9f9c96", 0.92),
  rubber: solid("#3a3f45", "#2a2e33", 0.88),
  paper: solid("#fbfaf6", "#e4e1d8", 0.95),
  screen: physical(solid("#1d2630", "#0e141a", 0.18), { clearcoat: 1, emissive: 0.08 }),
  wire: solid("#c27c4a", "#b06d3e", 0.35, 0.9),
  light: { ...solid("#fff4d6", "#ffe9b0", 0.4), emissive: 0.9 },
  accent: { ...solid("#0f8b7a", "#3fb7a5", 0.38), token: "accent", emissive: 0.04 },
  tension: { ...solid("#d85a3a", "#ef8a6c", 0.4), token: "tension", emissive: 0.04 },
  muted: { ...solid("#b9c2cb", "#5d6873", 0.7), token: "muted" },
  ink: { ...solid("#141a21", "#e6ebf0", 0.6), token: "ink" },
  ghost: { ...solid("#9aa5b1", "#7d8894", 0.8), opacity: 0.22, ghost: true, token: "muted" },
} as const satisfies Readonly<Record<MaterialName, MaterialPreset>>;

/** Default for objects that name no material. */
export const DEFAULT_MATERIAL: MaterialName = "plastic";
