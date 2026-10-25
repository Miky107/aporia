import { nativeGestureParams } from "./native-gestures.js";
import {
  defaultParameterStep,
  intersectParameterDomain,
  snapParameter,
  type SceneSpec,
} from "@aporia/core";
import { CATALOG_RULES } from "../catalog/index.js";
import { resolveParams } from "../bindings/index.js";
import type { InteractionSpec, SpecExtensions } from "../spec-extensions.js";

/**
 * A control the host draws: every one sets exactly one numeric param that something in the figure reads. `label` is the
 * composer's words for it in the reader's language, or empty when the composer gave none (the host names it generically).
 */
export interface SceneControl {
  readonly id: string;
  readonly kind: "slider" | "stepper" | "toggle" | "select";
  readonly param: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** Discrete values for a stepper, in order; empty for sliders and toggles. */
  readonly values: readonly number[];
  readonly labels?: readonly string[];
  readonly visibleAt?: { readonly param: string; readonly values: readonly number[] };
  readonly init: number;
  /** True when a play button may run the control through its range (processes, time, discrete stages). */
  readonly playable: boolean;
  /** Exact input fallback for a quantity already manipulated in the scene. */
  readonly precisionOnly?: boolean;
}

/** A stepper with more stops than this reads as a slider; the play button stays. */
const MAX_STOPS = 24;
const PARAM_REF = /\$([A-Za-z_]\w*)/g;
const TIME_PARAMS: ReadonlySet<string> = new Set(["t", "time"]);

/** O(size of spec) Params something paints from: `$name` in primitives, model, derived or simulation, and bindings. */
export function paramsRead(spec: SceneSpec, ext: SpecExtensions): ReadonlySet<string> {
  const text = JSON.stringify([
    spec.primitives,
    spec.model.expr ?? "",
    ext.derived,
    ext.simulation ?? {},
  ]);
  const named = [...text.matchAll(PARAM_REF)].map((m) => m[1] ?? "");
  const ids = new Set(spec.primitives.map((p) => p.id));
  const bound = (spec.bindings ?? [])
    .filter((b) => b.to.some((t) => ids.has(t.split(".")[0] ?? "")))
    .map((b) => b.param);
  const time = ext.simulation === undefined ? [] : ["t"];
  const sandbox = spec.primitives.some((p) => p.type === "sandbox")
    ? Object.keys(resolveParams(ext))
    : [];
  return new Set([...named, ...bound, ...time, ...sandbox, ...nativeGestureParams(spec).keys()]);
}

const ordered = (a: number, b: number): readonly [number, number] => (a <= b ? [a, b] : [b, a]);

/** O(1) Range of a control: the interaction's, else the param declaration's, else [0, 1]. */
function rangeOf(
  ext: SpecExtensions,
  i: InteractionSpec,
  param: string,
): readonly [number, number] {
  const [a, b] = i.range ?? ext.params[param]?.range ?? [0, 1];
  return ordered(a ?? 0, b ?? 1);
}

/** O(stops) The stops of a discrete control: declared numeric values, else the step grid when it is short. */
function stopsOf(
  i: InteractionSpec,
  [min, max]: readonly [number, number],
  step: number,
): number[] {
  if (i.kind === "select" && i.values?.every((v) => typeof v === "string"))
    return i.values.map((_, index) => index);
  const declared = (i.values ?? []).filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v),
  );
  if (declared.length > 0) return declared;
  const count = Math.floor((max - min) / step + 1e-9) + 1;
  if (count > MAX_STOPS || count < 2) return [];
  return Array.from({ length: count }, (_, k) => snapParameter(min + k * step, { min, max, step }));
}

interface Source {
  readonly spec: SceneSpec;
  readonly ext: SpecExtensions;
  readonly init: Readonly<Record<string, number>>;
}

const SETTERS: ReadonlySet<string> = new Set(["slider", "stepper", "toggle", "select", "play"]);

/** O(1) The model's step grid, else the interaction's step or an initial-value-preserving default. */
const stepOf = (
  src: Source,
  i: InteractionSpec,
  param: string,
  [min, max]: readonly [number, number],
): number =>
  src.ext.params[param]?.step ?? i.step ?? defaultParameterStep(min, max, src.init[param] ?? min);

/** O(1) How the host draws it: a switch, a stepper when it has stops to step through, else a slider. */
function kindOf(i: InteractionSpec, values: readonly number[]): SceneControl["kind"] {
  if (i.kind === "toggle") return "toggle";
  if (i.kind === "select" && i.values?.every((v) => typeof v === "string")) return "select";
  return i.kind !== "slider" && values.length > 1 ? "stepper" : "slider";
}

interface Span {
  readonly range: readonly [number, number];
  readonly step: number;
  readonly values: readonly number[];
}

/** O(stops) Range, step and stops of a numeric setter; a toggle is the two-stop span [0, 1]. */
function spanOf(src: Source, i: InteractionSpec, param: string): Span {
  if (i.kind === "toggle") return { range: [0, 1], step: 1, values: [] };
  const requested = rangeOf(src.ext, i, param);
  const step = stepOf(src, i, param, requested);
  const [lo, hi] = src.ext.params[param]?.range ?? requested;
  const domain = intersectParameterDomain(
    { min: Math.min(lo, hi), max: Math.max(lo, hi), step },
    { min: requested[0], max: requested[1] },
  );
  const range: readonly [number, number] = [domain.min, domain.max];
  return { range, step, values: stopsOf(i, range, step > 0 ? step : 1) };
}

/** O(1) First and last stop, else the range. */
const endsOf = (
  values: readonly number[],
  range: readonly [number, number],
): readonly [number, number] => [values[0] ?? range[0], values[values.length - 1] ?? range[1]];

/** O(1) A play button runs steppers, time-like params and simulations through their range. */
const playableOf = (src: Source, interaction: InteractionSpec, param: string): boolean =>
  interaction.kind === "play" || (TIME_PARAMS.has(param) && src.ext.simulation !== undefined);

const visibilityOf = (i: InteractionSpec): Pick<SceneControl, "visibleAt"> =>
  i.visibleAt === undefined ? {} : { visibleAt: i.visibleAt };

/** O(stops) One drawable control from an interaction, or none when its kind is not a numeric setter. */
function controlOf(src: Source, i: InteractionSpec, index: number): SceneControl[] {
  const param = i.sets;
  if (param === undefined || !SETTERS.has(i.kind)) return [];
  const { range, step, values } = spanOf(src, i, param);
  if (i.kind === "select" && values.length === 0) return [];
  const kind = kindOf(i, values);
  const [lo, hi] = controlEnds(kind, values, range);
  const stops = kind === "stepper" || kind === "select" ? values : [];
  return [
    {
      id: i.id ?? `control-${String(index)}`,
      kind,
      param,
      label: i.label,
      min: lo,
      max: hi,
      step,
      values: stops,
      ...visibilityOf(i),
      ...(kind === "select" ? { labels: i.values as string[] } : {}),
      init: src.init[param] ?? lo,
      playable: playableOf(src, i, param),
    },
  ];
}

/**
 * O(params) Sliders for declared params with a range that something reads but no setter sets. A slider takes the label
 * of another interaction on the same param (a drag names what it moves), else none.
 */
function implied(
  src: Source,
  read: ReadonlySet<string>,
  taken: ReadonlySet<string>,
  labels: ReadonlyMap<string, string>,
): InteractionSpec[] {
  return Object.entries(src.ext.params)
    .filter(
      ([name, decl]) =>
        decl.owner !== "agent" && decl.range !== undefined && read.has(name) && !taken.has(name),
    )
    .map(([name, decl]) => {
      const [a = 0, b = 1] = decl.range ?? [];
      const step =
        decl.step ?? defaultParameterStep(Math.min(a, b), Math.max(a, b), src.init[name] ?? a);
      const short = Number.isInteger(step) && Math.abs(b - a) / step < MAX_STOPS;
      return {
        kind: short ? "stepper" : "slider",
        sets: name,
        label: labels.get(name) ?? "",
        range: [a, b],
        step,
      };
    });
}

/**
 * O(interactions) The params several declared drags set: each mark is its own keyboard slider, so they get no implied
 * slider (one drag alone keeps a named slider beside it). 2D drags always count: two sliders would split one gesture.
 */
function draggedParams(all: SpecExtensions["interaction"]): string[] {
  const drags = all.filter((i) => i.kind === "drag");
  const many = drags.length > 1;
  return drags
    .flatMap((i) => (many || i.setsY !== undefined ? [i.sets, i.setsY] : []))
    .filter((n): n is string => n !== undefined);
}

/** O(spec) The controls of a parsed spec: declared numeric setters that drive something, then implied sliders, capped by the catalog. */
export function controlsOfSpec(spec: SceneSpec, ext: SpecExtensions): SceneControl[] {
  const read = paramsRead(spec, ext);
  const src: Source = { spec, ext, init: resolveParams(ext) };
  const all = ext.interaction;
  const declared = all.flatMap((i, k) => controlOf(src, i, k));
  const native = nativeGestureParams(spec);
  const labels = new Map([
    ...native,
    ...all.flatMap((i) =>
      i.sets !== undefined && i.label !== "" ? [[i.sets, i.label] as const] : [],
    ),
  ]);
  const live = declared.filter((c) => read.has(c.param));
  const taken = new Set([...declared.map((c) => c.param), ...draggedParams(all)]);
  const extra = implied(src, read, taken, labels).flatMap((i, k) =>
    controlOf(src, i, live.length + k),
  );
  const fallback = extra.map((c) =>
    native.has(c.param) ? { ...c, kind: "slider" as const, values: [], precisionOnly: true } : c,
  );
  return [...live, ...fallback].slice(0, CATALOG_RULES.rules.maxControls);
}

function controlEnds(
  kind: SceneControl["kind"],
  values: readonly number[],
  range: readonly [number, number],
): readonly [number, number] {
  return kind === "slider" ? range : endsOf(values, range);
}
