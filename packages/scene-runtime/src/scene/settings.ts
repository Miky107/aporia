import type { Degradation } from "../degrade/index.js";
import { createLocale, type Locale } from "../i18n/locale.js";
import type { Params } from "../model/index.js";
import type { LiveRegion } from "../paint.js";
import type { Derived, RendererMap } from "../primitives/types.js";
import { loadedRenderers } from "../renderers.js";
import type { SimulationCache } from "../simulation/index.js";
import type { VNode } from "../vdom/index.js";
import type { ExternalSlot } from "./externals.js";

export interface RenderOptions {
  /** BCP-47 tag of the text the runtime writes and of its number, plural and list formats; `en` by default. */
  readonly locale?: string;
  /** Model-authored translations of `MESSAGES` by key; a missing key reads in English. */
  readonly messages?: Readonly<Record<string, string>>;
  /** Param values by name; missing params default to their declared `init`, then their range's lower bound. */
  readonly params?: Readonly<Record<string, number>>;
  readonly width?: number;
  readonly height?: number;
  readonly reducedMotion?: boolean;
  /** Replaces or adds renderers by primitive type (tests, experiments). */
  readonly renderers?: RendererMap;
  /** Stages already passed (`prediction`, `answer`); primitives with a later `revealAfter` are withheld. */
  readonly revealed?: readonly string[];
  /**
   * Hide every derived value (`{derived.*}` of the alt text, readouts of a derived value, verdicts and `RenderResult.derived`)
   * until the `prediction` (or `answer`) stage is revealed; the visuals are still painted. Off by default.
   */
  readonly maskDerived?: boolean;
  /** Share trajectories between instances. */
  readonly simulationCache?: SimulationCache;
}

export interface RenderResult {
  readonly tree: VNode;
  /** Derived values by primitive id. */
  readonly derived: Readonly<Record<string, Derived>>;
  readonly a11yText: string;
  readonly degradation: Degradation;
  /** Readouts that assistive tech should announce when they change. */
  readonly live: readonly LiveRegion[];
  /** Regions another engine fills (`space3d`, `sandbox`), with the params and derived numbers they read. */
  readonly externals: readonly ExternalSlot[];
}

export interface Settings {
  readonly locale: Locale;
  readonly params: Params;
  readonly width: number;
  readonly height: number;
  readonly reducedMotion: boolean;
  readonly renderers: RendererMap;
  readonly revealed: ReadonlySet<string>;
  readonly maskDerived: boolean;
}

const DEFAULT_WIDTH = 640;
const DEFAULT_HEIGHT = 400;

/** O(renderers). Types whose renderer is not loaded yet degrade like a failed renderer (see `preloadRenderers`). */
export const settingsOf = (options: RenderOptions): Settings => ({
  locale: createLocale(options.locale, options.messages),
  params: options.params ?? {},
  width: options.width ?? DEFAULT_WIDTH,
  height: options.height ?? DEFAULT_HEIGHT,
  reducedMotion: options.reducedMotion ?? false,
  renderers: { ...loadedRenderers(), ...options.renderers },
  revealed: new Set(options.revealed ?? []),
  maskDerived: options.maskDerived ?? false,
});
