import type { MaterialName } from "../scene/spec.js";
import {
  DEFAULT_MATERIAL,
  MATERIAL_PRESETS,
  type MaterialPreset,
  type ThemeToken,
} from "./presets.js";

/** Host appearance: light / dark plus optional colour tokens read from the host (CSS variables). */
export interface Space3dTheme {
  readonly dark: boolean;
  readonly accent?: string;
  readonly tension?: string;
  readonly ink?: string;
  readonly muted?: string;
  /** Figure background; the ground shadow and fog blend into it. */
  readonly surface?: string;
}

export const LIGHT_THEME: Space3dTheme = { dark: false };

/** Everything a renderer needs to build one material; plain data, no three.js. */
export interface MaterialLook {
  readonly name: MaterialName;
  readonly kind: "standard" | "physical";
  readonly color: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly opacity: number;
  readonly transparent: boolean;
  readonly transmission: number;
  readonly clearcoat: number;
  readonly emissive: number;
  readonly ghost: boolean;
}

const isMaterialName = (name: string): name is MaterialName =>
  Object.hasOwn(MATERIAL_PRESETS, name);

/** Unknown names fall back to the default, so a typo never breaks a figure (the server validator reports it). */
export const materialName = (name: string | undefined): MaterialName =>
  name !== undefined && isMaterialName(name) ? name : DEFAULT_MATERIAL;

const tokenColor = (token: ThemeToken | undefined, theme: Space3dTheme): string | undefined =>
  token === undefined ? undefined : theme[token];

function baseColor(preset: MaterialPreset, theme: Space3dTheme): string {
  return tokenColor(preset.token, theme) ?? (theme.dark ? preset.dark : preset.light);
}

/** O(1) Name + theme → material look. `opacity` multiplies the preset's own opacity. */
export function resolveMaterial(
  name: string | undefined,
  theme: Space3dTheme,
  opacity = 1,
): MaterialLook {
  const resolved = materialName(name);
  const preset: MaterialPreset = MATERIAL_PRESETS[resolved];
  const alpha = Math.max(0, Math.min(1, (preset.opacity ?? 1) * opacity));
  return {
    name: resolved,
    kind: preset.kind,
    color: baseColor(preset, theme),
    roughness: preset.roughness,
    metalness: preset.metalness,
    opacity: alpha,
    transparent: alpha < 1,
    transmission: preset.transmission ?? 0,
    clearcoat: preset.clearcoat ?? 0,
    emissive: (preset.emissive ?? 0) + (theme.dark ? 0.03 : 0),
    ghost: preset.ghost ?? false,
  };
}

/** The flat colour used by lines, points, labels and the SVG fallback. */
export const flatColor = (name: string | undefined, theme: Space3dTheme): string =>
  resolveMaterial(name, theme).color;

/** CSS variable each token follows in SVG fallbacks (same names as scene-runtime's 2D renderer). */
export const CSS_TOKEN: Readonly<Record<ThemeToken, string>> = {
  accent: "--scene-accent",
  tension: "--scene-tension",
  ink: "--scene-ink",
  muted: "--scene-muted",
};

/** SVG paint for a material: a themed CSS variable for token materials, the light/dark colour otherwise. */
export function svgPaint(name: string | undefined, theme: Space3dTheme): string {
  const preset: MaterialPreset = MATERIAL_PRESETS[materialName(name)];
  const color = baseColor(preset, theme);
  return preset.token === undefined ? color : `var(${CSS_TOKEN[preset.token]}, ${color})`;
}
