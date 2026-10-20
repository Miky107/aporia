import type { SceneSpec } from "@aporia/core";
import { DEFAULT_LANG, type Lang } from "./i18n/lang.js";
import { buildFrame } from "./frame/index.js";
import { createEvaluator, createModel, evalDerived, withDerived, type Params } from "./model/index.js";
import { curveFunction } from "./primitives/curve/sample.js";
import type { Derived, RenderCtx } from "./primitives/types.js";
import type { Trajectory } from "./simulation/types.js";
import { NO_EXTENSIONS, type SpecExtensions } from "./spec-extensions.js";
import { asString, RenderError, type Props } from "./props/read.js";

export interface ContextInput {
  readonly model: SceneSpec["model"];
  readonly props: readonly Props[];
  readonly params: Params;
  readonly width: number;
  readonly height: number;
  readonly reducedMotion: boolean;
  /** Language of the static text; `en` by default. */
  readonly lang?: Lang;
  readonly ext?: SpecExtensions;
  readonly sim?: Trajectory;
  readonly revealed?: ReadonlySet<string>;
  /** Values of `model.derived` already computed (a clean model reuses them). */
  readonly derivedVars?: Readonly<Record<string, number>>;
  /** Clip id of the first frame; defaults to `aporia-plot`. */
  readonly clipId?: string;
}

const DEFAULT_ALIASES = ["f", "model"];
const MOTION = { style: "transition: all 180ms ease-out" } as const;
const CLIP_ID = "aporia-plot";
/** Attributes that clip marks to the plot rectangle with this clipPath id. */
export const clipOf = (id: string): Record<string, string> => ({ "clip-path": `url(#${id})` });
const NO_REVEALED: ReadonlySet<string> = new Set();

const idsOfType = (props: readonly Props[], type: string): string[] =>
  props.filter((p) => p["type"] === type).map((p) => asString(p["id"], ""));

/** The parts of the context that come straight from the input. */
const scene = (input: ContextInput): Pick<RenderCtx, "ext" | "data" | "sim" | "revealed"> => ({
  ext: input.ext ?? NO_EXTENSIONS,
  data: input.model.data ?? {},
  sim: input.sim,
  revealed: input.revealed ?? NO_REVEALED,
});

/** Per-render context: model, frame (when there is an `axes`), evaluator and memo, all keyed by the resolved props. */
export function createContext(input: ContextInput): RenderCtx {
  const { model: spec, props, params, width, height, reducedMotion } = input;
  const axes = props.find((p) => p["type"] === "axes");
  const frame = axes ? buildFrame(axes, width, height) : undefined;
  const clipId = input.clipId ?? CLIP_ID;
  const aliases = new Set([...DEFAULT_ALIASES, ...idsOfType(props, "curve")]);
  const memos = new Map<string, unknown>();
  const base = createEvaluator(spec, aliases, params);
  const derivedVars = input.derivedVars ?? evalDerived(input.ext?.derived ?? {}, base);
  const evaluate = withDerived(base, derivedVars);
  const derived = new Map<string, Derived>(Object.keys(derivedVars).length > 0 ? [["model", derivedVars]] : []);
  const ctx: RenderCtx = {
    width,
    height,
    params,
    reducedMotion,
    lang: input.lang ?? DEFAULT_LANG,
    model: createModel(spec, params),
    frame,
    primitives: props,
    derived,
    evalExpr: evaluate,
    fnOf(curveId) {
      const curve = props.find((p) => p["type"] === "curve" && p["id"] === curveId);
      if (!curve) throw new RenderError(`no curve with id ${curveId}`);
      return curveFunction(curve, ctx);
    },
    memo<T>(key: string, make: () => T): T {
      if (!memos.has(key)) memos.set(key, make());
      return memos.get(key) as T;
    },
    ...scene(input),
    clipId,
    motion: reducedMotion ? {} : MOTION,
    clip: frame ? clipOf(clipId) : {},
  };
  return ctx;
}
