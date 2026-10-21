import type { SceneSpec } from "../../contracts.js";
import { primitiveInfo, type Catalog } from "../catalog.js";

/** A learner-visible string that asserts something checkable, with the claim targets that may cover it. */
export interface FactualItem {
  readonly path: string;
  readonly text: string;
  readonly targets: readonly string[];
}

const DATE = /\b(?:1\d{3}|20\d{2})\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/;
const QUOTE = /[«“"][^»”"]{3,}[»”"]/;
const NUMERIC = /\d{3,}|\d[.,]\d|\d\s?%/;

/** True when the text carries a date, a quotation or a figure. Computed values (`$param`) are the engine's, not assertions. */
export const hasMarker = (text: string): boolean =>
  !text.includes("$") && (DATE.test(text) || QUOTE.test(text) || NUMERIC.test(text));

const strings = (value: unknown, path: string): { path: string; text: string }[] => {
  if (typeof value === "string") return [{ path, text: value }];
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${path}[${String(i)}]`));
  if (value !== null && typeof value === "object")
    return Object.entries(value).flatMap(([k, v]) => strings(v, `${path}.${k}`));
  return [];
};

const fromPrimitives = (spec: SceneSpec, catalog: Catalog): FactualItem[] =>
  spec.primitives.flatMap((p, i) =>
    (primitiveInfo(catalog, p.type)?.factual ?? []).flatMap((prop) =>
      strings(p[prop], `primitives[${String(i)}].${prop}`).map(({ path, text }) => ({
        path,
        text,
        targets: [p.id, `${p.id}.${prop}`],
      })),
    ),
  );

/** Event labels and string `at` values; an ordinal `at` (an integer under three digits) is a position, not a date. */
const fromEvents = (spec: SceneSpec): FactualItem[] =>
  (spec.model.data?.events ?? []).flatMap((e, i) => {
    const targets = e.id === undefined ? [] : [`event:${e.id}`];
    const base = `model.data.events[${String(i)}]`;
    return [
      ...(e.label === undefined ? [] : [{ path: `${base}.label`, text: e.label, targets }]),
      ...(typeof e.at === "string" ? [{ path: `${base}.at`, text: e.at, targets }] : []),
    ];
  });

/** Everything in the figure that makes a dated, quoted or numeric assertion. */
export const factualItems = (spec: SceneSpec, catalog: Catalog): FactualItem[] =>
  [...fromPrimitives(spec, catalog), ...fromEvents(spec)].filter(({ text }) => hasMarker(text));

/** Target keys a claim declares (`id`, `id.prop`, `event:id`). */
export const claimTargets = (spec: SceneSpec): ReadonlySet<string> =>
  new Set((spec.claims ?? []).flatMap((c) => c.targets ?? []));
