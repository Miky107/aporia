import type { Frame } from "../frame/index.js";
import type { Locale } from "../i18n/locale.js";
import type { ExpressionEvaluator, Fn, Params, SceneModel } from "../model/index.js";
import type { Props } from "../props/read.js";
import type { Trajectory } from "../simulation/types.js";
import type { SpecExtensions } from "../spec-extensions.js";
import type { AttrInput, VNode } from "../vdom/index.js";

/** A derived value: numbers for geometry and readouts, strings or arrays where the structure needs them (annotations, ids). */
export type DerivedValue = number | string | readonly (number | string)[];
export type Derived = Record<string, DerivedValue>;

/** Everything a primitive may read while deriving, describing or painting. */
export interface RenderCtx {
  readonly width: number;
  readonly height: number;
  readonly params: Params;
  readonly reducedMotion: boolean;
  /** Language of the text the runtime writes (alt text, fallback headers, number format). */
  readonly locale: Locale;
  readonly model: SceneModel;
  /** Present when the scene has an `axes` or a `number-line` primitive; tables are self-framed. */
  readonly frame: Frame | undefined;
  /** Resolved props (bindings and `$param` applied) of every primitive, in scene order. */
  readonly primitives: readonly Props[];
  /** Derived values by primitive id, filled in phase order while the scene renders. */
  readonly derived: Map<string, Derived>;
  readonly evalExpr: ExpressionEvaluator;
  /** Evaluates at the declared params' initial values (reference poses such as an illustration's ghost); built on first use. */
  readonly evalInitial: ExpressionEvaluator;
  /** Props of the primitive `id` bound at the initial params (an illustration's ghost); built on first use. */
  initialPropsOf(id: string): Props | undefined;
  /** The function drawn by the curve with this id (NaN where undefined). */
  fnOf(curveId: string): Fn;
  memo<T>(key: string, make: () => T): T;
  /** Declared v2 fields (claims, citations, interaction, layout...); empty for v1 specs. */
  readonly ext: SpecExtensions;
  /** `model.data` of the spec (events, links, nodes, text) read by structure primitives. */
  readonly data: Readonly<Record<string, unknown>>;
  /** Trajectory of `model.simulation` (series are `sim.<name>`), when the model has one. */
  readonly sim: Trajectory | undefined;
  /** Stages already passed (`prediction`, `answer`); readouts with a later `revealAfter` are withheld. */
  readonly revealed: ReadonlySet<string>;
  /** Derived values are hidden from every text (alt text, readouts, verdicts) until the person has predicted. */
  readonly masked: boolean;
  /** Id of the clipPath that clips marks to this primitive's plot rectangle. */
  readonly clipId: string;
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
