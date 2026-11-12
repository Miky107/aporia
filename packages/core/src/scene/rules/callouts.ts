import type { SceneSpec } from "../../contracts.js";
import { indexed, violation, type Primitive, type Rule, type Violation } from "../violation.js";
import { illustrationPieces } from "./figures.js";
import {
  MAX_OBJECT_DEPTH,
  isRecord,
  recordsOf,
  repeatedAt,
  textOf,
  treeOf,
  type Rec,
} from "./records.js";

const TARGETS = "callout-targets-resolve";
/** A bad target's message lists at most this many of the valid ones. */
const MAX_LISTED = 16;

/** O(n) The `id` of every object in an array prop. */
const idsOf = (value: unknown): string[] =>
  recordsOf(value)
    .map((r) => textOf(r["id"]))
    .filter((id) => id !== "");

/** O(n) Each link of an array prop as `<from>-<to>`, the name a callout gives an edge. */
const linksOf = (value: unknown): string[] =>
  recordsOf(value).map((r) => `${textOf(r["from"])}-${textOf(r["to"])}`);

/** O(lines) The lines of a code block as `L<n>`, numbered from `startLine`. */
function codeLines(p: Primitive): string[] {
  const start = typeof p["startLine"] === "number" ? p["startLine"] : 1;
  const count = textOf(p["text"]).split("\n").length;
  return Array.from({ length: count }, (_, k) => `L${String(start + k)}`);
}

/** O(1) A list given inline, else read from `model.data[key]` (as the structure primitives read it). */
const inlineOrData = (p: Primitive, key: string, spec: SceneSpec): unknown => {
  const own = p[key];
  if (Array.isArray(own)) return own;
  const data: unknown = (spec.model as Rec)["data"];
  return isRecord(data) ? data[key] : undefined;
};

type PieceLister = (p: Primitive, spec: SceneSpec) => string[];

/** The pieces a callout may name inside a primitive, by type; a type missing here is named whole. */
const PIECES: Readonly<Record<string, PieceLister>> = {
  illustration: illustrationPieces,
  assembly: (p) => idsOf(p["pieces"]),
  code: (p) => [...idsOf(p["spans"]), ...codeLines(p)],
  table: (p) => recordsOf(p["rows"]).map((row) => textOf(row["_id"])),
  space3d: (p) => treeOf(p["objects"], "", MAX_OBJECT_DEPTH).map((n) => n.id),
  "graph-nodes": (p) => [...idsOf(p["nodes"]), ...linksOf(p["edges"])],
  bar: (p, spec) => {
    const rows: unknown = Array.isArray(p["data"])
      ? p["data"]
      : isRecord((spec.model as Rec)["data"]) && typeof p["data"] === "string"
        ? ((spec.model as Rec)["data"] as Rec)[p["data"]]
        : undefined;
    const key = typeof p["x"] === "string" ? p["x"] : "x";
    return recordsOf(rows).map((row) => textOf(row[key]));
  },
  tree: (p) => idsOf(p["nodes"]),
  "state-machine": (p) => [...idsOf(p["states"]), ...linksOf(p["transitions"])],
  timeline: (p, spec) => idsOf(inlineOrData(p, "events", spec)),
  "argument-map": (p) => [
    ...(isRecord(p["claim"]) ? idsOf([p["claim"]]) : []),
    ...idsOf(p["grounds"]),
    ...idsOf(p["warrants"]),
    ...idsOf(p["rebuttals"]),
  ],
  "parts-map": (p) => idsOf(p["regions"]),
  "annotated-text": (p) => idsOf(p["spans"]),
};

/** O(pieces) Every piece a callout may name inside `p`, deduplicated, in the order written. */
export const calloutPieces = (p: Primitive, spec: SceneSpec): string[] => [
  ...new Set(PIECES[p.type]?.(p, spec).filter((id) => id !== "") ?? []),
];

const BARE_LINE = /^\d+$/;
/** An axis mark of a frame: `x=<value>` or `y=<value>` (a number line has only x). */
const AXIS_MARK = /^[xy]=-?(?:\d+\.?\d*|\.\d+)$/;
const FRAMES = new Set(["axes", "number-line"]);

/** O(1) Whether `piece` is an axis mark `p` draws: x or y on axes, x on a number line. */
const axisMark = (p: Primitive, piece: string): boolean =>
  FRAMES.has(p.type) && AXIS_MARK.test(piece) && (p.type === "axes" || piece.startsWith("x"));

/**
 * O(pieces) Whether `piece` is one of `pieces`; a code line may also be named by its bare number (`12` for `L12`), and a
 * frame's axis mark by its value (`x=2`).
 */
const names = (p: Primitive, pieces: readonly string[], piece: string): boolean =>
  pieces.includes(piece) ||
  axisMark(p, piece) ||
  (p.type === "code" && BARE_LINE.test(piece) && pieces.includes(`L${piece}`));

/** O(pieces) The valid targets inside `owner`, for the repair message; long lists are cut. */
function validList(owner: string, pieces: readonly string[]): string {
  if (pieces.length === 0)
    return `it has no pieces to point at; target '${owner}' to point at it whole`;
  const shown = pieces.slice(0, MAX_LISTED).join(", ");
  const more = pieces.length > MAX_LISTED ? `, … (${String(pieces.length - MAX_LISTED)} more)` : "";
  return `valid targets of ${owner}: ${shown}${more} (as '${owner}.<id>'), or '${owner}' for the whole primitive`;
}

/** O(pieces) The target of one callout: `<primitive>` or `<primitive>.<piece>`, both existing. */
function targetViolations(target: string, path: string, spec: SceneSpec): Violation[] {
  const dot = target.indexOf(".");
  const owner = dot < 0 ? target : target.slice(0, dot);
  const piece = dot < 0 ? "" : target.slice(dot + 1);
  const p = spec.primitives.find((q) => q.id === owner);
  if (!p) {
    const ids = spec.primitives.filter((q) => q.type !== "callouts").map((q) => q.id);
    return [
      violation(TARGETS, path, `no primitive with id '${owner}'; primitives: ${ids.join(", ")}`),
    ];
  }
  const pieces = calloutPieces(p, spec);
  if (piece === "" || names(p, pieces, piece)) return [];
  return [
    violation(
      TARGETS,
      path,
      `${p.type} '${owner}' has no '${piece}' to point at; ${validList(owner, pieces)}`,
    ),
  ];
}

/** O(items x pieces) One callouts primitive: numbers used once, targets that exist. */
function calloutViolations(items: readonly Rec[], path: string, spec: SceneSpec): Violation[] {
  const numberOf = (it: Rec): string => (typeof it["n"] === "number" ? String(it["n"]) : "");
  const twice = repeatedAt(items.map(numberOf));
  return items.flatMap((it, k) => {
    const here = `${path}.items[${String(k)}]`;
    const n = numberOf(it);
    return [
      ...(twice.has(k) && n !== ""
        ? [violation(TARGETS, `${here}.n`, `callout ${n} is numbered twice`)]
        : []),
      ...targetViolations(textOf(it["target"]), `${here}.target`, spec),
    ];
  });
}

/** Every callout points at a primitive that exists, and at a piece that primitive has (a node, a line, a row...). */
export const calloutTargetsResolve: Rule = {
  id: TARGETS,
  check: (spec) =>
    indexed(spec)
      .filter(({ p }) => p.type === "callouts")
      .flatMap(({ p, path }) => calloutViolations(recordsOf(p["items"]), path, spec)),
};
