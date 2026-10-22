import type { SceneSpec } from "../../contracts.js";
import { parseTextExpr, textConditions } from "../../expression/text-expr.js";
import { indexed } from "../violation.js";
import { dynamicSources } from "./dynamic.js";
import { isRecord, recordsOf, type Rec } from "./records.js";

/** `<primitiveId>.<prop>` (e.g. `r.value` in a riemann-area scene) reads another primitive, not an expression. */
export const PRIMITIVE_REFERENCE = /^[a-z][a-z0-9_-]*\.[A-Za-z_][\w.]*$/;

/** An expression written inside a primitive's nested props, with where it sits. */
export interface ExprSource {
  readonly path: string;
  readonly source: string;
}

/** Groups and objects nest no deeper than this many levels below the walk's start (the contracts allow 4). */
const WALK_DEPTH = 6;

const at = (path: string, k: number): string => `${path}[${String(k)}]`;

/** O(items) A number field that may be an expression, or a vector / list of points of them (two levels at most). */
function values(path: string, value: unknown, level = 0): ExprSource[] {
  if (typeof value === "string")
    return PRIMITIVE_REFERENCE.test(value) ? [] : [{ path, source: value }];
  if (!Array.isArray(value) || level > 1) return [];
  return (value as unknown[]).flatMap((v, k) => values(at(path, k), v, level + 1));
}

/** O(branches) The numeric conditions of a text expression (a callout state, a tone). */
const textual = (path: string, value: unknown): ExprSource[] =>
  typeof value === "string"
    ? textConditions(parseTextExpr(value)).map((source) => ({ path, source }))
    : [];

/** O(fields) Every listed field of one object read as numbers or expressions. */
const fields = (raw: Rec, path: string, names: readonly string[]): ExprSource[] =>
  names.flatMap((name) => values(`${path}.${name}`, raw[name]));

const PART_FIELDS = ["x", "y", "width", "height", "rx", "ry", "cx", "cy", "r"] as const;
const PART_MORE = ["x1", "y1", "x2", "y2", "visible", "opacity"] as const;
const TRANSFORM_FIELDS = ["rotate", "about", "translate", "scale"] as const;

/** O(parts) Expressions of illustration parts and their children. */
function partSources(value: unknown, path: string, level: number): ExprSource[] {
  if (level > WALK_DEPTH) return [];
  return recordsOf(value).flatMap((raw, k) => {
    const here = at(path, k);
    const transform = isRecord(raw["transform"])
      ? fields(raw["transform"], `${here}.transform`, TRANSFORM_FIELDS)
      : [];
    return [
      ...fields(raw, here, [...PART_FIELDS, ...PART_MORE]),
      ...transform,
      ...textual(`${here}.tone`, raw["tone"]),
      ...partSources(raw["children"], `${here}.children`, level + 1),
    ];
  });
}

const illustrationSources = (p: Rec, path: string): ExprSource[] => [
  ...partSources(p["parts"], `${path}.parts`, 0),
  ...recordsOf(p["links"]).flatMap((l, k) => [
    ...fields(l, at(`${path}.links`, k), ["width", "visible"]),
    ...textual(`${at(`${path}.links`, k)}.tone`, l["tone"]),
  ]),
];

const OBJECT_FIELDS = [
  "position",
  "rotation",
  "scale",
  "pivot",
  "visible",
  "opacity",
  "size",
  "radius",
  "radiusTop",
  "height",
  "tube",
  "depth",
  "from",
  "to",
  "path",
  "outline",
  "profile",
  "z",
  "r",
  "tRange",
] as const;

/** O(objects) Expressions of space3d objects and their group children. */
function objectSources(value: unknown, path: string, level: number): ExprSource[] {
  if (level > WALK_DEPTH) return [];
  return recordsOf(value).flatMap((raw, k) => [
    ...fields(raw, at(path, k), OBJECT_FIELDS),
    ...objectSources(raw["children"], `${at(path, k)}.children`, level + 1),
  ]);
}

/** Array props of `code` whose items may be expressions (a top-level string is checked as a prop already). */
const listItems = (p: Rec, path: string, names: readonly string[]): ExprSource[] =>
  names.flatMap((name) => (Array.isArray(p[name]) ? values(`${path}.${name}`, p[name]) : []));

const WALKERS: Readonly<Record<string, (p: Rec, path: string) => ExprSource[]>> = {
  illustration: illustrationSources,
  space3d: (p, path) => objectSources(p["objects"], `${path}.objects`, 0),
  callouts: (p, path) =>
    recordsOf(p["items"]).flatMap((it, k) =>
      textual(`${at(`${path}.items`, k)}.state`, it["state"]),
    ),
  code: (p, path) => listItems(p, path, ["focus", "dim"]),
  curve: (p, path) => listItems(p, path, ["domain"]),
};

/**
 * O(nested values) Expressions inside nested props (illustration parts and links, space3d objects, callout states,
 * code focus lines, curve domain ends, `toneWhen`, `{{ … }}` text slots), which the top-level prop rules do not reach. Text expressions
 * contribute their conditions.
 */
export const nestedSources = (spec: SceneSpec): ExprSource[] => [
  ...indexed(spec).flatMap(({ p, path }) => WALKERS[p.type]?.(p, path) ?? []),
  ...dynamicSources(spec),
];
