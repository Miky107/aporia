import type { SceneSpec } from "../contracts.js";

/** A `model.derived` value as the contract spells it: the expression, or the expression with chip settings. */
export type DerivedDecl = NonNullable<SceneSpec["model"]["derived"]>[string];

/** A derived value listed as a chip under the figure. */
export interface DerivedChip {
  readonly name: string;
  readonly label: string;
  readonly unit: string;
  readonly precision: number | undefined;
}

/** O(1) The expression of a derived value, whichever form it was written in. */
export const derivedSource = (decl: DerivedDecl): string =>
  typeof decl === "string" ? decl : decl.expr;

/** O(d) `model.derived` as plain expressions by name. */
export function derivedSources(
  derived: Readonly<Record<string, DerivedDecl>> | undefined,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(derived ?? {}).map(([name, decl]) => [name, derivedSource(decl)]),
  );
}

/** O(d) The derived values marked `chip: true`, in declaration order. */
export function derivedChips(
  derived: Readonly<Record<string, DerivedDecl>> | undefined,
): DerivedChip[] {
  return Object.entries(derived ?? {}).flatMap(([name, decl]) =>
    typeof decl === "object" && decl.chip === true
      ? [{ name, label: decl.label ?? name, unit: decl.unit ?? "", precision: decl.precision }]
      : [],
  );
}

/** One tour step with its optional fields filled in. */
export interface TourStepDecl {
  readonly id: string;
  readonly title: string;
  readonly caption: string;
  readonly set: Readonly<Record<string, number | string | boolean>>;
  readonly focus: readonly string[];
}

/** O(steps) The tour steps of a spec with defaults applied. */
export function tourSteps(tour: SceneSpec["tour"]): TourStepDecl[] {
  return (tour?.steps ?? []).map((step) => ({
    id: step.id,
    title: step.title ?? "",
    caption: step.caption,
    set: step.set ?? {},
    focus: step.focus ?? [],
  }));
}
