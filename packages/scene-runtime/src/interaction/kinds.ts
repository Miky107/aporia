import type { InteractionKind, InteractionSpec } from "../spec-extensions.js";
import { InteractionError } from "./errors.js";
import type { EvidenceValue, TestType } from "./types.js";

/** Hard ceiling of points kept from a `draw` gesture. */
export const MAX_DRAW_POINTS = 512;
const DEFAULT_RANGE: readonly [number, number] = [0, 1];
/** The contract's `maxLength` ceiling: a `type` interaction without one truncates here. */
const DEFAULT_MAX_LENGTH = 500;

/** The declared `id`, else the label: the name used in messages. */
const nameOf = (spec: InteractionSpec): string => spec.id ?? spec.label;
const bad = (spec: InteractionSpec, why: string): InteractionError =>
  new InteractionError("invalid-value", `${nameOf(spec)} (${spec.kind}): ${why}`);
const isFinite_ = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function finiteOf(spec: InteractionSpec, raw: unknown): number {
  if (!isFinite_(raw)) throw bad(spec, "expected a finite number");
  return raw;
}

function boundsOf(spec: InteractionSpec): readonly [number, number] {
  const [a, b] = spec.range ?? DEFAULT_RANGE;
  return a <= b ? [a, b] : [b, a];
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** O(1) clamp into range, snapped to the step grid anchored at the lower bound. */
function slider(spec: InteractionSpec, raw: unknown): number {
  const [lo, hi] = boundsOf(spec);
  const v = clamp(finiteOf(spec, raw), lo, hi);
  if (spec.step === undefined) return v;
  return clamp(lo + Math.round((v - lo) / spec.step) * spec.step, lo, hi);
}

/** O(n) nearest declared numeric value (ties go to the earlier one); string `values` belong to `select`. */
function stepper(spec: InteractionSpec, raw: unknown): number {
  const values = (spec.values ?? []).filter(isFinite_);
  if (!values.length)
    throw new InteractionError("invalid-spec", `${nameOf(spec)}: stepper needs numeric values`);
  const v = finiteOf(spec, raw);
  let best = values[0] ?? 0;
  for (const c of values) if (Math.abs(c - v) < Math.abs(best - v)) best = c;
  return best;
}

/** O(1) boolean (or 0/1) as 0 | 1. */
function toggle(spec: InteractionSpec, raw: unknown): number {
  if (typeof raw === "boolean") return raw ? 1 : 0;
  if (raw === 0 || raw === 1) return raw;
  throw bad(spec, "expected a boolean");
}

/** O(1) number clamped into range, or a [x, y] pair clamped per axis. */
function drag(spec: InteractionSpec, raw: unknown): EvidenceValue {
  const [lo, hi] = boundsOf(spec);
  if (Array.isArray(raw)) {
    if (raw.length !== 2) throw bad(spec, "expected a [x, y] pair");
    return raw.map((c) => clamp(finiteOf(spec, c), lo, hi));
  }
  return clamp(finiteOf(spec, raw), lo, hi);
}

/** O(n) membership in `items` (strings) or `values` (numbers). */
function select(spec: InteractionSpec, raw: unknown): number | string {
  if (typeof raw === "string" && new Set(spec.items).has(raw)) return raw;
  if (isFinite_(raw) && spec.values?.includes(raw)) return raw;
  throw bad(spec, "value is not among the options");
}

/** O(n) permutation check with a Set. */
function order(spec: InteractionSpec, raw: unknown): readonly string[] {
  const items = spec.items ?? [];
  if (!Array.isArray(raw) || raw.length !== items.length)
    throw bad(spec, "expected a permutation of items");
  const allowed = new Set(items);
  const seen = new Set<unknown>();
  for (const r of raw) {
    if (typeof r !== "string" || !allowed.has(r) || seen.has(r))
      throw bad(spec, "expected a permutation of items");
    seen.add(r);
  }
  return raw as readonly string[];
}

/** O(L) string truncated to maxLength UTF-16 units. */
function type(spec: InteractionSpec, raw: unknown): string {
  if (typeof raw !== "string") throw bad(spec, "expected a string");
  return raw.slice(0, spec.maxLength ?? DEFAULT_MAX_LENGTH);
}

function isPoint(p: unknown): p is readonly [number, number] {
  return Array.isArray(p) && p.length === 2 && isFinite_(p[0]) && isFinite_(p[1]);
}

/** Deterministic even downsample keeping first and last point: O(m). */
function downsample<T>(points: readonly T[], max: number): readonly T[] {
  if (points.length <= max) return points;
  return Array.from(
    { length: max },
    (_, i) => points[Math.round((i * (points.length - 1)) / (max - 1))] as T,
  );
}

/** O(n) validates [x, y] pairs, bounds them to 512 points, returns flat [x0, y0, x1, y1, ...]. */
function draw(spec: InteractionSpec, raw: unknown): readonly number[] {
  if (!Array.isArray(raw) || !raw.every(isPoint))
    throw bad(spec, "expected an array of finite [x, y] pairs");
  return downsample(raw as readonly (readonly [number, number])[], MAX_DRAW_POINTS).flat();
}

export interface KindDef {
  readonly normalise: (spec: InteractionSpec, raw: unknown) => EvidenceValue;
  /** ADR-008 class used when the spec has no known `as`. */
  readonly testType: TestType;
}

/** Declarative table: kind -> normaliser + default evidence class. */
export const KINDS: Readonly<Record<InteractionKind, KindDef>> = {
  slider: { normalise: slider, testType: "I" },
  stepper: { normalise: stepper, testType: "I" },
  toggle: { normalise: toggle, testType: "I" },
  drag: { normalise: drag, testType: "I" },
  select: { normalise: select, testType: "R" },
  order: { normalise: order, testType: "R" },
  type: { normalise: type, testType: "J" },
  draw: { normalise: draw, testType: "R" },
  play: { normalise: slider, testType: "I" },
};

/**
 * Conventional `as` names -> ADR-008 class (R-11 §3 table: prediction is Interpretar, justification is Justificar):
 * prediction -> I (the learner interprets before seeing), answer -> R, justification -> J,
 * probe -> T (the learner applies the model to a value it was not shown). `as` is a free name in the contract,
 * so any other name keeps the kind default.
 */
export const AS_TEST_TYPE: ReadonlyMap<string, TestType> = new Map<string, TestType>([
  ["prediction", "I"],
  ["answer", "R"],
  ["justification", "J"],
  ["probe", "T"],
]);

/** O(1) evidence class of an interaction: a conventional `as` wins over the kind default. */
export function testTypeOf(spec: InteractionSpec): TestType {
  const byAs = spec.as === undefined ? undefined : AS_TEST_TYPE.get(spec.as);
  return byAs ?? KINDS[spec.kind].testType;
}
