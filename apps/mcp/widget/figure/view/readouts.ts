// Readouts of a figure: label-readout primitives, `model.derived` chips and the values a sandbox reports, each with its
// provenance. Chips sit under the figure with a seal; at most one is lit, the one that changed last (docs/UX.md §7).
import { derivedChips, type SceneSpec } from "@aporia/core";
import type { Derived } from "@aporia/scene-runtime";

import type { Readout } from "../../../src/shared/types.js";
import type { SealKind, Text } from "../../shared/i18n.js";
import { isRecord, listAt, num, recordAt, str } from "../../shared/read.js";
import { sealElement } from "../../shared/seal.js";

export interface ReadoutRow extends Omit<Readout, "provenance"> {
  readonly provenance: SealKind;
  /** Listed as a chip under the figure. */
  readonly chip: boolean;
  readonly precision?: number;
}

type DerivedMap = Readonly<Record<string, Derived>>;

const valueOf = (v: unknown): string | number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" ? v : undefined;

/** label-readout primitives whose value the figure shows now; withheld ones are absent from `derived`. O(primitives). */
function labelReadouts(spec: unknown, derived: DerivedMap): ReadoutRow[] {
  return listAt(spec, "primitives").flatMap((p): ReadoutRow[] => {
    if (!isRecord(p) || p["type"] !== "label-readout") return [];
    const key = str(p["id"]) ?? "";
    const value = valueOf(derived[key]?.["value"]);
    if (key === "" || value === undefined) return [];
    const unit = str(p["unit"]);
    const precision = num(p["precision"]);
    return [
      {
        key,
        label: str(p["label"]) ?? key,
        value,
        provenance: "computed",
        chip: p["chip"] === true,
        ...(unit ? { unit } : {}),
        ...(precision === undefined ? {} : { precision }),
      },
    ];
  });
}

/** `model.derived` values marked as chips (core `derivedChips`), read from the runtime's `derived.model`. O(derived). */
function modelChips(spec: unknown, derived: DerivedMap): ReadoutRow[] {
  const decls = recordAt(recordAt(spec, "model"), "derived") as NonNullable<
    SceneSpec["model"]["derived"]
  >;
  const values = derived["model"] ?? {};
  return derivedChips(decls).flatMap((c): ReadoutRow[] => {
    const value = valueOf(values[c.name]);
    if (value === undefined) return [];
    return [
      {
        key: c.name,
        label: c.label,
        value,
        provenance: "computed",
        chip: true,
        ...(c.unit ? { unit: c.unit } : {}),
        ...(c.precision === undefined ? {} : { precision: c.precision }),
      },
    ];
  });
}

/** Every readout the 2D scene shows now. O(primitives + derived). */
export const sceneReadouts = (spec: unknown, derived: DerivedMap): ReadoutRow[] => [
  ...labelReadouts(spec, derived),
  ...modelChips(spec, derived),
];

/** The contract's readouts for figure_state and the model context; sandbox values keep the `computed` provenance. O(n). */
export const contractReadouts = (rows: readonly ReadoutRow[]): Readout[] =>
  rows.map((r) => ({
    key: r.key,
    label: r.label,
    value: r.value,
    ...(r.unit === undefined ? {} : { unit: r.unit }),
    provenance: r.provenance === "code" ? "computed" : r.provenance,
  }));

/** The key whose value differs from `before`, preferring the last one listed; undefined when nothing changed. O(n). */
export function changedKey(
  before: readonly ReadoutRow[],
  after: readonly ReadoutRow[],
): string | undefined {
  const old = new Map(before.map((r) => [r.key, r.value]));
  return after.findLast((r) => old.has(r.key) && old.get(r.key) !== r.value)?.key;
}

/** "≈ 0.71 m/s" or "= 3": approximate when rounding changed the number. O(1). */
export function formatValue(row: ReadoutRow, text: Text): string {
  const unit = row.unit ? ` ${row.unit}` : "";
  if (typeof row.value !== "number") return `= ${String(row.value)}${unit}`;
  const digits = row.precision ?? 2;
  const shown = text.num(row.value, digits);
  const exact = Math.abs(Number(row.value.toFixed(digits)) - row.value) < 1e-12;
  return `${exact ? "=" : "≈"} ${shown}${unit}`;
}

/** One chip: label, value and its seal. O(1). */
function chip(row: ReadoutRow, text: Text, lit: boolean): HTMLLIElement {
  const li = document.createElement("li");
  li.className = lit ? "chip lit" : "chip";
  li.dataset["key"] = row.key;
  const label = document.createElement("span");
  label.className = "chip-label";
  label.textContent = row.label;
  const value = document.createElement("span");
  value.className = "chip-value";
  value.textContent = formatValue(row, text);
  li.append(label, " ", value, sealElement(text.t, row.provenance));
  return li;
}

/** Renders the chips of `rows` into `list`, lighting `lit`. Hidden when there are none. O(chips). */
export function renderChips(
  list: HTMLElement,
  rows: readonly ReadoutRow[],
  text: Text,
  lit?: string,
): void {
  const chips = rows.filter((r) => r.chip);
  list.replaceChildren(...chips.map((r) => chip(r, text, r.key === lit)));
  list.hidden = chips.length === 0;
}
