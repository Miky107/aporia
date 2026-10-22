import type { SceneSpec } from "@aporia/core";
import { DEFAULT_LOCALE, type Locale } from "./i18n/locale.js";
import { frameOf, isFrameType } from "./frame/index.js";
import { resolveParams } from "./bindings/params.js";
import {
  createEvaluator,
  createModel,
  evalDerived,
  withDerived,
  type ExpressionEvaluator,
  type Params,
} from "./model/index.js";
import { plotGutter } from "./primitives/callouts/plot.js";
import { curveFunction } from "./primitives/curve/sample.js";
import type { Derived, RenderCtx } from "./primitives/types.js";
import type { Trajectory } from "./simulation/types.js";
import { NO_EXTENSIONS, type SpecExtensions } from "./spec-extensions.js";
import { asString, RenderError, type Props } from "./props/read.js";
import { isMasking } from "./reveal.js";

export interface ContextInput {
  readonly model: SceneSpec["model"];
  readonly props: readonly Props[];
  readonly params: Params;
  readonly width: number;
  readonly height: number;
  readonly reducedMotion: boolean;
  /** Language of the text the runtime writes; English by default. */
  readonly locale?: Locale;
  readonly ext?: SpecExtensions;
  readonly sim?: Trajectory;
  readonly revealed?: ReadonlySet<string>;
  /** Hide derived values from the text until the prediction stage is revealed (see `RenderOptions.maskDerived`). */
  readonly maskDerived?: boolean;
  /** Values of `model.derived` already computed (a clean model reuses them). */
  readonly derivedVars?: Readonly<Record<string, number>>;
  /** Clip id of the first frame; defaults to `aporia-plot`. */
  readonly clipId?: string;
  /** Props bound at the declared params' initial values, built on first use; `props` when absent. */
  readonly initialProps?: () => readonly Props[];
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
const scene = (
  input: ContextInput,
): Pick<RenderCtx, "ext" | "data" | "sim" | "revealed" | "masked"> => ({
  ext: input.ext ?? NO_EXTENSIONS,
  data: input.model.data ?? {},
  sim: input.sim,
  revealed: input.revealed ?? NO_REVEALED,
  masked: isMasking(input.maskDerived ?? false, input.revealed ?? NO_REVEALED),
});

/** O(derived) The evaluator at the declared params' `init` values, with `model.derived` recomputed there. */
function initialEvaluator(input: ContextInput, aliases: ReadonlySet<string>): ExpressionEvaluator {
  const ext = input.ext ?? NO_EXTENSIONS;
  const base = createEvaluator(input.model, aliases, resolveParams(ext));
  return withDerived(base, evalDerived(ext.derived, base));
}

/**
 * Per-render context: model, frame (its first `axes` or `number-line`, narrowed by the column its callouts need on the
 * right), evaluator and memo, all keyed by the resolved props.
 */
export function createContext(input: ContextInput): RenderCtx {
  const { model: spec, props, params, width, height, reducedMotion } = input;
  const framing = props.find((p) => isFrameType(p["type"]));
  const frame = frameOf(framing, width - plotGutter(framing, props, width, height), height);
  const clipId = input.clipId ?? CLIP_ID;
  const aliases = new Set([...DEFAULT_ALIASES, ...idsOfType(props, "curve")]);
  const memos = new Map<string, unknown>();
  const base = createEvaluator(spec, aliases, params);
  const derivedVars = input.derivedVars ?? evalDerived(input.ext?.derived ?? {}, base);
  const evaluate = withDerived(base, derivedVars);
  const derived = new Map<string, Derived>(
    Object.keys(derivedVars).length > 0 ? [["model", derivedVars]] : [],
  );
  let initial: ExpressionEvaluator | undefined;
  let initialProps: readonly Props[] | undefined;
  const ctx: RenderCtx = {
    width,
    height,
    params,
    reducedMotion,
    locale: input.locale ?? DEFAULT_LOCALE,
    model: createModel(spec, params),
    frame,
    primitives: props,
    derived,
    evalExpr: evaluate,
    evalInitial(source, vars) {
      initial ??= initialEvaluator(input, aliases);
      return initial(source, vars);
    },
    initialPropsOf(id) {
      initialProps ??= input.initialProps?.() ?? props;
      return initialProps.find((p) => p["id"] === id);
    },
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
