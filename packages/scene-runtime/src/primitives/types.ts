import type { Frame } from "../frame/index.js";
import type { ExpressionEvaluator, Fn, Params, SceneModel } from "../model/index.js";
import type { Props } from "../props/read.js";
import type { AttrInput, VNode } from "../vdom/index.js";

export type Derived = Record<string, number>;

/** Everything a primitive may read while deriving, describing or painting. */
export interface RenderCtx {
  readonly width: number;
  readonly height: number;
  readonly params: Params;
  readonly reducedMotion: boolean;
  readonly model: SceneModel;
  /** Present when the scene has an `axes` primitive; tables are self-framed. */
  readonly frame: Frame | undefined;
  /** Resolved props (bindings and `$param` applied) of every primitive, in scene order. */
  readonly primitives: readonly Props[];
  /** Derived values by primitive id, filled in phase order while the scene renders. */
  readonly derived: Map<string, Derived>;
  readonly evalExpr: ExpressionEvaluator;
  /** The function drawn by the curve with this id (NaN where undefined). */
  fnOf(curveId: string): Fn;
  memo<T>(key: string, make: () => T): T;
  /** `transition` style for marks; empty under reduced motion. */
  readonly motion: AttrInput;
  /** Clips marks to the plot rectangle; empty without a frame. */
  readonly clip: AttrInput;
}

/** Declarative renderer of one catalog primitive. */
export interface PrimitiveDef {
  /** Evaluation order: frames, marks, structure, then annotations that read other derived values. */
  readonly phase: number;
  /** Readouts announced through `aria-live`. */
  readonly live?: boolean;
  render(props: Props, ctx: RenderCtx): VNode[];
  derive(props: Props, ctx: RenderCtx): Derived;
  describe(props: Props, derived: Derived, ctx: RenderCtx): string;
}

export type RendererMap = Readonly<Record<string, PrimitiveDef>>;
