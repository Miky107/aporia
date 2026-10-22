// Readouts of a figure: label-readout primitives, `model.derived` values marked as chips and the values a sandbox reports,
// each with its provenance. The figure draws its own readouts (docs/UX.md §3); these rows only feed the model context and
// `figure_state`, never a bar under the figure.
import { derivedChips, type SceneSpec } from "@aporia/core";
import type { Derived } from "@aporia/scene-runtime";

import type { Provenance, Readout } from "../../../src/shared/types.js";
import { isRecord, listAt, recordAt, str } from "../../shared/read.js";

/** A readout as the view holds it: the contract's provenances plus `code`, for values a sandbox computed. */
export interface ReadoutRow extends Omit<Readout, "provenance"> {
  readonly provenance: Provenance | "code";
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
    return [
      {
        key,
        label: str(p["label"]) ?? key,
        value,
        provenance: "computed",
        ...(unit ? { unit } : {}),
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
        ...(c.unit ? { unit: c.unit } : {}),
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
