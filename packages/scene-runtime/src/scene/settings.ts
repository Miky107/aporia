import type { Degradation } from "../degrade/index.js";
import { resolveLang, type Lang } from "../i18n/lang.js";
import type { EvidenceEvent } from "../interaction/index.js";
import type { Params } from "../model/index.js";
import type { LiveRegion } from "../paint.js";
import type { Derived, RendererMap } from "../primitives/types.js";
import { loadedRenderers } from "../renderers.js";
import type { SimulationCache } from "../simulation/index.js";
import type { VNode } from "../vdom/index.js";

export interface RenderOptions {
  /** BCP-47 language of the static text; its base language is used, `en` by default and `es` supported. */
  readonly lang?: string;
  /** Param values by name; missing params default to declared `init`s, then the control's lower bound. */
  readonly params?: Readonly<Record<string, number>>;
  readonly width?: number;
  readonly height?: number;
  readonly reducedMotion?: boolean;
  /** Replaces or adds renderers by primitive type (tests, experiments). */
  readonly renderers?: RendererMap;
  /** Stages already passed (`prediction`, `answer`); primitives with a later `revealAfter` are withheld. */
  readonly revealed?: readonly string[];
  /** Moment the evidence events belong to. */
  readonly momentId?: string;
  /** Injected clock for evidence timestamps (ms); defaults to `Date.now`. */
  readonly now?: () => number;
  /** Receives every evidence event an interaction emits. */
  readonly onEvidence?: (event: EvidenceEvent) => void;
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
}

export interface Settings {
  readonly lang: Lang;
  readonly params: Params;
  readonly width: number;
  readonly height: number;
  readonly reducedMotion: boolean;
  readonly renderers: RendererMap;
  readonly revealed: ReadonlySet<string>;
}

const DEFAULT_WIDTH = 640;
const DEFAULT_HEIGHT = 400;

/** O(renderers). Types whose renderer is not loaded yet degrade like a failed renderer (see `preloadRenderers`). */
export const settingsOf = (options: RenderOptions): Settings => ({
  lang: resolveLang(options.lang),
  params: options.params ?? {},
  width: options.width ?? DEFAULT_WIDTH,
  height: options.height ?? DEFAULT_HEIGHT,
  reducedMotion: options.reducedMotion ?? false,
  renderers: { ...loadedRenderers(), ...options.renderers },
  revealed: new Set(options.revealed ?? []),
});
