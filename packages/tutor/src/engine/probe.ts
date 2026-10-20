import type { SceneSpec } from "@aporia/core/generated";
import type { ExpectedAnswer } from "@aporia/guardrails";
import { createSceneInstance } from "@aporia/scene-runtime";

type Probe = NonNullable<NonNullable<SceneSpec["question"]>["probe"]>;

/** Truth computed by code from `question.probe`; the model never states the answer (ADR-023 §3). */
export type Truth =
  | { readonly kind: "direction"; readonly value: "up" | "down" | "same" }
  | { readonly kind: "value"; readonly value: number }
  | { readonly kind: "order"; readonly value: readonly string[] }
  | { readonly kind: "span_ref"; readonly value: readonly [number, number] }
  | { readonly kind: "form"; readonly value: string };

export interface PredictionLike {
  readonly kind: string;
  readonly value?: unknown;
}

const SAME_EPS = 1e-9;
const REVEALED = ["prediction", "answer"] as const;

function readoutAt(spec: SceneSpec, probe: Probe, at: number): number | undefined {
  if (probe.readout === undefined || probe.param === undefined) return undefined;
  const scene = createSceneInstance(spec, { params: { [probe.param]: at }, revealed: REVEALED });
  const raw = scene.derived[probe.readout]?.["value"];
  scene.dispose();
  return typeof raw === "number" && Number.isFinite(raw) ? raw : undefined;
}

function sweep(spec: SceneSpec, probe: Probe): Truth | undefined {
  if (probe.from === undefined || probe.to === undefined) return undefined;
  const a = readoutAt(spec, probe, probe.from);
  const b = readoutAt(spec, probe, probe.to);
  if (a === undefined || b === undefined) return undefined;
  const kind = spec.question?.expects.kind;
  if (kind === "value") return { kind: "value", value: b };
  const delta = b - a;
  const same = Math.abs(delta) <= SAME_EPS * Math.max(1, Math.abs(a), Math.abs(b));
  return { kind: "direction", value: same ? "same" : delta > 0 ? "up" : "down" };
}

const labelOf = (e: Readonly<Record<string, unknown>>): string => {
  const label = e["label"] ?? e["id"];
  return typeof label === "string" ? label : "";
};
const rank = (e: Readonly<Record<string, unknown>>): number => {
  const r = e["order"] ?? e["at"];
  return typeof r === "number" ? r : 0;
};

function ordering(spec: SceneSpec, key: string): Truth | undefined {
  const items = (spec.model.data as Readonly<Record<string, unknown>> | undefined)?.[key];
  if (!Array.isArray(items)) return undefined;
  const rows = items.filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null);
  return { kind: "order", value: [...rows].sort((p, q) => rank(p) - rank(q)).map(labelOf) };
}

function lookup(spec: SceneSpec, key: string): Truth | undefined {
  const form = (spec.model.data as Readonly<Record<string, unknown>> | undefined)?.[key];
  return typeof form === "string" ? { kind: "form", value: form } : undefined;
}

export function computeTruth(spec: SceneSpec): Truth | undefined {
  const probe = spec.question?.probe;
  if (!probe) return undefined;
  if (probe.span) return { kind: "span_ref", value: [probe.span[0] ?? 0, probe.span[1] ?? 0] };
  if (probe.order !== undefined) return ordering(spec, probe.order);
  if (probe.lookup !== undefined) return lookup(spec, probe.lookup);
  return sweep(spec, probe);
}

const normalize = (s: string): string => s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");

function overlaps(a: readonly [number, number], b: unknown): boolean {
  if (!Array.isArray(b) || typeof b[0] !== "number" || typeof b[1] !== "number") return false;
  return b[0] < a[1] && a[0] < b[1];
}

function sameValue(truth: number, predicted: unknown): boolean {
  if (typeof predicted !== "number") return false;
  return Math.abs(truth - predicted) <= Math.max(1e-6, Math.abs(truth) * 0.02);
}

function sameOrder(truth: readonly string[], predicted: unknown): boolean {
  return Array.isArray(predicted) && predicted.length === truth.length && predicted.every((p, i) => normalize(String(p)) === normalize(truth[i] ?? ""));
}

/** `unknown` when the prediction is of another kind than the truth: we never guess a verdict. */
export function compareWithTruth(truth: Truth, prediction: PredictionLike | undefined): "match" | "mismatch" | "unknown" {
  if (!prediction) return "unknown";
  const kindOk = prediction.kind === truth.kind || (truth.kind === "span_ref" && prediction.kind === "span_ref");
  if (!kindOk) return "unknown";
  const p = prediction.value;
  const hit = {
    direction: () => p === truth.value,
    value: () => sameValue(truth.value as number, p),
    order: () => sameOrder(truth.value as readonly string[], p),
    span_ref: () => overlaps(truth.value as readonly [number, number], p),
    form: () => typeof p === "string" && normalize(p) === normalize(truth.value as string),
  }[truth.kind]();
  return hit ? "match" : "mismatch";
}

/** The slice of the truth the output guard can scan for (direction and value only). */
export function expectedAnswerOf(truth: Truth | undefined): ExpectedAnswer | undefined {
  if (truth?.kind === "direction") return { kind: "direction", value: truth.value };
  if (truth?.kind === "value") return { kind: "value", value: truth.value };
  return undefined;
}
