import { freeVariables, parse, type SceneSpec } from "@aporia/core";
import { SceneSpecSchema } from "../catalog/index.js";
import { resolveParams } from "../bindings/index.js";
import { paramsRead } from "../interaction/index.js";
import { splitSpec } from "../spec/index.js";
import type { SpecExtensions } from "../spec-extensions.js";
import type { VNode } from "../vdom/index.js";
import { compositionProblems } from "./display-composition.js";
import { looseJoints, strandedPieces, unusedJoints } from "./display-loose.js";
import { meaningProblems, type Series } from "./display-meaning.js";
import type { DisplayProblem } from "./display-types.js";
import { createSceneInstance } from "./instance.js";
import type { RenderOptions } from "./settings.js";
import { sweepFigure, type Sweep } from "./sweep.js";
import { sharedArea, textBoxes, type TextBox } from "./text-boxes.js";
import { textOverLines } from "./display-lines.js";

export type { DisplayProblem, DisplayProblemCode } from "./display-types.js";

export interface DisplayCheckOptions {
  /** Canvas the figure is checked at; the web's default figure is 640x400. */
  readonly width?: number;
  readonly height?: number;
  readonly locale?: string;
  readonly messages?: Readonly<Record<string, string>>;
}

const WIDTH = 640;
const HEIGHT = 400;
/** Text may graze the edge by this much (halo, rounding) before it counts as cut off. */
const EDGE_SLACK = 2;
/** Two text runs overlap when they share more than this fraction of the smaller one. */
const OVERLAP = 0.2;
const DERIVED_REF = /^([a-z][a-z0-9_-]*)\.[A-Za-z_]\w*$/;
/** An id a person would not write as a label: snake_case, camelCase, kebab-case or with digits. */
const ID_LIKE = /_|\d|[a-z][A-Z]|^[a-z]+(?:-[a-z0-9]+)+$/;

type Primitive = SceneSpec["primitives"][number];

/** O(size of spec) Every `id` value anywhere in the spec: primitives, graph nodes, events, claims. */
function idsIn(value: unknown, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) for (const v of value) idsIn(v, out);
  else if (value !== null && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      if (key === "id" && typeof v === "string") out.add(v);
      else idsIn(v, out);
    }
  }
  return out;
}

/** O(params + refs) Params something reads or an interaction sets that nothing declares. */
function unboundParams(spec: SceneSpec, ext: SpecExtensions): DisplayProblem[] {
  const known = new Set([...Object.keys(resolveParams(ext)), ...Object.keys(ext.derived)]);
  if (ext.simulation !== undefined) known.add("t");
  const setters = ext.interaction.flatMap((i) => (i.sets === undefined ? [] : [i.sets]));
  const missing = [...new Set([...paramsRead(spec, ext), ...setters])].filter((p) => !known.has(p));
  return missing.map((p) => ({
    code: "unbound_param",
    message: `param ${p} is used but not declared in model.params`,
  }));
}

/** O(primitives) Readouts whose value names neither a primitive, the model nor the simulation. */
function unboundReadouts(spec: SceneSpec): DisplayProblem[] {
  const ids = new Set(spec.primitives.map((p) => p.id));
  return spec.primitives.flatMap((p: Primitive) => {
    const value = (p as Record<string, unknown>)["value"];
    if (p.type !== "label-readout" || typeof value !== "string") return [];
    const ref = DERIVED_REF.exec(value)?.[1];
    if (ref === undefined || ids.has(ref) || ref === "model" || ref === "sim") return [];
    return [
      {
        code: "unbound_readout",
        message: `readout ${p.id} reads ${value}, which no primitive provides`,
      } as const,
    ];
  });
}

/** O(texts) Painted text that is a raw identifier from the spec instead of a label. */
function rawIds(boxes: readonly TextBox[], ids: ReadonlySet<string>): DisplayProblem[] {
  const shown = new Set(boxes.map((b) => b.text).filter((t) => ids.has(t) && ID_LIKE.test(t)));
  return [...shown].map((t) => ({
    code: "raw_id_label",
    message: `the identifier "${t}" is shown as a label; give it a readable label`,
  }));
}

/** O(texts) Text cut off by the canvas edge. */
function outside(boxes: readonly TextBox[], width: number, height: number): DisplayProblem[] {
  const s = EDGE_SLACK;
  return boxes
    .filter((b) => b.x < -s || b.y < -s || b.x + b.w > width + s || b.y + b.h > height + s)
    .map((b) => ({
      code: "text_outside",
      message: `the text "${b.text}" falls outside the figure`,
    }));
}

/** O(texts^2) Text runs drawn on top of each other; at most a few dozen per figure. */
function overlaps(boxes: readonly TextBox[]): DisplayProblem[] {
  const found: DisplayProblem[] = [];
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1)) {
      const smaller = Math.min(a.w * a.h, b.w * b.h);
      if (smaller > 0 && sharedArea(a, b) / smaller > OVERLAP)
        found.push({
          code: "text_overlap",
          message: `the texts "${a.text}" and "${b.text}" overlap`,
        });
    }
  });
  return found;
}

/** O(nodes) What the painted tree shows wrongly: raw ids, text off the canvas, text over text or over a line. */
export function paintedProblems(
  tree: VNode,
  ids: ReadonlySet<string>,
  width: number,
  height: number,
): DisplayProblem[] {
  const boxes = textBoxes(tree);
  return [
    ...rawIds(boxes, ids),
    ...outside(boxes, width, height),
    ...overlaps(boxes),
    ...textOverLines(tree),
  ];
}

const DATA_SERIES: ReadonlySet<string> = new Set(["scatter", "bar", "area"]);

/** O(|of|) True unless `of` (or the model's expression, for `of: "model"`) never names `x`; other aliases count as reading it. */
function readsX(of: unknown, model: SceneSpec["model"]): boolean {
  const source = of === "model" && typeof model.expr === "string" ? model.expr : of;
  if (typeof source !== "string") return true;
  const parsed = parse(source);
  return !parsed.ok || parsed.value.kind === "ident" || freeVariables(parsed.value).includes("x");
}

/** O(primitives) The curves of a scene, and whether something else is plotted beside them. */
const seriesOf = (spec: SceneSpec): Series => ({
  curves: spec.primitives.filter((p) => p.type === "curve").map((p) => p.id),
  hasData: spec.primitives.some((p) => DATA_SERIES.has(p.type)),
  withoutX: spec.primitives
    .filter((p) => p.type === "curve" && !readsX(p["of"], spec.model))
    .map((p) => p.id),
});

/** What the display gate found, and what moving the figure's controls does to it (undefined when it could not be painted). */
export interface DisplayReport {
  readonly problems: DisplayProblem[];
  readonly sweep: Sweep | undefined;
  /** Joints (`assembly.joint`) that still pull their pieces apart as they turn: a flaw of quality, not a reason to omit the figure. */
  readonly loose: readonly string[];
  /** Joints (`assembly.joint`) that no piece rides, so turning them moves nothing: also a flaw of quality. */
  readonly idle: readonly string[];
  /** Bands (`assembly.band`) with an end drawn off the pieces they hold, or left behind as a joint turns: also a flaw of quality. */
  readonly stranded: readonly string[];
}

/**
 * O(render + texts^2 + controls * repaint) The display gate: every reason a figure must not reach the reader, with the
 * sweep of its controls. No problem means it may be shown. A figure the runtime could only draw in part (a primitive
 * replaced by its fallback table, the table or text rung) is a failure here, not a display mode. Never throws.
 */
export function displayReport(input: unknown, options: DisplayCheckOptions = {}): DisplayReport {
  const width = options.width ?? WIDTH;
  const height = options.height ?? HEIGHT;
  const settings: RenderOptions = {
    width,
    height,
    reducedMotion: true,
    revealed: ["prediction", "answer"],
    ...(options.locale === undefined ? {} : { locale: options.locale }),
    ...(options.messages === undefined ? {} : { messages: options.messages }),
  };
  const { tree, degradation } = createSceneInstance(input, settings);
  const invalid = (reasons: readonly string[]): DisplayReport => ({
    problems: reasons.map((message) => ({ code: "invalid_spec", message })),
    sweep: undefined,
    loose: [],
    idle: [],
    stranded: [],
  });
  if (degradation.rung === "table" || degradation.rung === "text")
    return invalid(degradation.reasons);
  const split = splitSpec(input);
  const parsed = SceneSpecSchema.safeParse(split.core);
  if (!parsed.success) return invalid(["the spec does not match the schema"]);
  const replaced = degradation.replaced.map((r, i): DisplayProblem => ({
    code: "degraded",
    message: `primitive ${degradation.reasons[i] ?? r}; it would be replaced by a fallback`,
  }));
  const series = seriesOf(parsed.data);
  const sweep = sweepFigure(input, settings, series.curves);
  const problems = [
    ...replaced,
    ...compositionProblems(parsed.data, split.ext.layout, width, height),
    ...unboundParams(parsed.data, split.ext),
    ...unboundReadouts(parsed.data),
    ...paintedProblems(tree, idsIn(input), width, height),
    ...meaningProblems(tree, sweep, series),
  ];
  return {
    problems,
    sweep,
    loose: looseJoints(parsed.data),
    idle: unusedJoints(parsed.data),
    stranded: strandedPieces(parsed.data),
  };
}

/** O(display report) The reasons a figure must not be shown; empty means it may be. Never throws. */
export const displayProblems = (
  input: unknown,
  options: DisplayCheckOptions = {},
): DisplayProblem[] => displayReport(input, options).problems;
