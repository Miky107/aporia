import type { SceneSpec } from "@aporia/core";
import { buildFrame } from "./frame/index.js";
import { createEvaluator, createModel, type Params } from "./model/index.js";
import { curveFunction } from "./primitives/curve/sample.js";
import type { Derived, RenderCtx } from "./primitives/types.js";
import { asString, RenderError, type Props } from "./props/read.js";

export interface ContextInput {
  readonly model: SceneSpec["model"];
  readonly props: readonly Props[];
  readonly params: Params;
  readonly width: number;
  readonly height: number;
  readonly reducedMotion: boolean;
}

const DEFAULT_ALIASES = ["f", "model"];
const MOTION = { style: "transition: all 180ms ease-out" } as const;
const CLIP = { "clip-path": "url(#aporia-plot)" } as const;

const idsOfType = (props: readonly Props[], type: string): string[] =>
  props.filter((p) => p["type"] === type).map((p) => asString(p["id"], ""));

/** Per-render context: model, frame (when there is an `axes`), evaluator and memo, all keyed by the resolved props. */
export function createContext(input: ContextInput): RenderCtx {
  const { model: spec, props, params, width, height, reducedMotion } = input;
  const axes = props.find((p) => p["type"] === "axes");
  const frame = axes ? buildFrame(axes, width, height) : undefined;
  const aliases = new Set([...DEFAULT_ALIASES, ...idsOfType(props, "curve")]);
  const memos = new Map<string, unknown>();
  const ctx: RenderCtx = {
    width,
    height,
    params,
    reducedMotion,
    model: createModel(spec, params),
    frame,
    primitives: props,
    derived: new Map<string, Derived>(),
    evalExpr: createEvaluator(spec, aliases, params),
    fnOf(curveId) {
      const curve = props.find((p) => p["type"] === "curve" && p["id"] === curveId);
      if (!curve) throw new RenderError(`no curve with id ${curveId}`);
      return curveFunction(curve, ctx);
    },
    memo<T>(key: string, make: () => T): T {
      if (!memos.has(key)) memos.set(key, make());
      return memos.get(key) as T;
    },
    motion: reducedMotion ? {} : MOTION,
    clip: frame ? CLIP : {},
  };
  return ctx;
}
