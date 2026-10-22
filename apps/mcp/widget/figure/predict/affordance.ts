// The prediction affordance of a spec: what control the person predicts with (docs/UX.md §5), derived from
// `question.expects` and `question.probe`. It is a widget concept: the runtime only computes the truth.
import type { ExpectsKind } from "../../../src/shared/types.js";

/** How the person predicts on the figure. */
export type PredictUi = "value" | "direction" | "order" | "choice" | "span" | "sketch" | "chat";

export interface AffordanceOption {
  readonly id: string;
  readonly label: string;
}

export interface Affordance {
  readonly kind: ExpectsKind;
  readonly ui: PredictUi;
  readonly unit?: string;
  readonly range?: readonly [number, number];
  readonly step?: number;
  readonly init?: number;
  /** Choices (choice), items to order (order), or markable spans (span). */
  readonly options?: readonly AffordanceOption[];
  /** Element ids the person may tap on the figure (choice / span); empty means any element with an id. */
  readonly targets?: readonly string[];
}

import { isRecord, num, recordAt, type Rec } from "../../shared/read.js";
import type { ShellFlags } from "../state/machine.js";

/** Where each expected answer is given: on the figure, or in the host's chat for free text. */
export const UI_OF: Readonly<Record<ExpectsKind, PredictUi>> = {
  value: "value",
  direction: "direction",
  order: "order",
  choice_free: "choice",
  span_ref: "span",
  shape: "sketch",
  form: "chat",
  stance: "chat",
};

const KINDS = Object.keys(UI_OF) as ExpectsKind[];
const isKind = (v: unknown): v is ExpectsKind => KINDS.includes(v as ExpectsKind);

/** A string or number as text; undefined for anything else. O(1). */
const scalar = (v: unknown): string | undefined =>
  typeof v === "string" || typeof v === "number" ? String(v) : undefined;

/** `{id,label}` items from strings or records (`id`/`key`, `label`/`text`/`title`). */
export function optionsOf(list: unknown): AffordanceOption[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((item, i): AffordanceOption[] => {
    if (typeof item === "string" || typeof item === "number")
      return [{ id: String(item), label: String(item) }];
    if (!isRecord(item)) return [];
    const id = scalar(item["id"]) ?? scalar(item["key"]) ?? String(i);
    const label = scalar(item["label"]) ?? scalar(item["text"]) ?? scalar(item["title"]) ?? id;
    return [{ id, label }];
  });
}

const DEFAULT_RANGE: readonly [number, number] = [0, 10];

function rangeOf(expects: Rec): { range: readonly [number, number]; step: number; init: number } {
  const r = Array.isArray(expects["range"]) ? expects["range"] : [];
  const lo = num(r[0]) ?? DEFAULT_RANGE[0];
  const hi = num(r[1]) ?? DEFAULT_RANGE[1];
  const range: readonly [number, number] = lo < hi ? [lo, hi] : DEFAULT_RANGE;
  const step = num(expects["step"]) ?? (range[1] - range[0]) / 20;
  return { range, step, init: num(expects["init"]) ?? (range[0] + range[1]) / 2 };
}

/** Items to order: `expects.options`, else the `model.data` list the probe orders by. */
function orderItems(spec: unknown, expects: Rec, probe: Rec): AffordanceOption[] {
  const own = optionsOf(expects["options"]);
  if (own.length > 0) return own;
  const key = typeof probe["order"] === "string" ? probe["order"] : "";
  return optionsOf(recordAt(recordAt(spec, "model"), "data")[key]);
}

const SHAPES: Readonly<
  Record<PredictUi, (spec: unknown, expects: Rec, probe: Rec) => Partial<Affordance>>
> = {
  value: (_s, e) => rangeOf(e),
  direction: () => ({}),
  order: (s, e, p) => ({ options: orderItems(s, e, p) }),
  choice: (_s, e) => ({
    options: optionsOf(e["options"]),
    targets: optionsOf(e["targets"]).map((o) => o.id),
  }),
  span: (_s, e) => ({ targets: optionsOf(e["targets"]).map((o) => o.id) }),
  sketch: () => ({}),
  chat: () => ({}),
};

/** The affordance of a spec's open question, or undefined when it has none. */
export function affordanceOf(spec: unknown): Affordance | undefined {
  const question = recordAt(spec, "question");
  const expects = recordAt(question, "expects");
  const kind = expects["kind"];
  if (!isKind(kind)) return undefined;
  const ui = UI_OF[kind];
  const unit = typeof expects["unit"] === "string" ? { unit: expects["unit"] } : {};
  return { kind, ui, ...unit, ...SHAPES[ui](spec, expects, recordAt(question, "probe")) };
}

/** True when the prediction is made on the figure (committed there), false when it goes to the chat. */
export const onFigure = (a: Affordance | undefined): boolean => a !== undefined && a.ui !== "chat";

/** Commit shows only when the prediction is made on the figure; a chat-only question has no button. */
export function figureFlags(flags: ShellFlags, a: Affordance | undefined): ShellFlags {
  const on = onFigure(a);
  return { ...flags, showFix: flags.showFix && on, fixEnabled: flags.fixEnabled && on };
}
