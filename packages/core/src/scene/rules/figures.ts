import type { SceneSpec } from "../../contracts.js";
import { ILLUSTRATION_LIMITS } from "../illustration-limits.js";
import { indexed, violation, type Primitive, type Rule, type Violation } from "../violation.js";
import {
  MAX_OBJECT_DEPTH,
  recordsOf,
  repeatedAt,
  textOf,
  treeOf,
  type Rec,
  type TreeNode,
} from "./records.js";

const RIG = "illustration-rig-resolves";
const LIMITS = "illustration-within-limits";
const MAX_PART_DEPTH = ILLUSTRATION_LIMITS.maxDepth;

/** O(parts) The parts of an illustration, each right before its children. */
const partsOf = (p: Primitive, path: string): TreeNode[] =>
  treeOf(p["parts"], `${path}.parts`, MAX_PART_DEPTH);

/** O(parts) Repeated ids, groups nested too deep and children under a part that is not a group. */
function partViolations(parts: readonly TreeNode[]): Violation[] {
  const twice = repeatedAt(parts.map((n) => n.id));
  return parts.flatMap((n, i) => [
    ...(twice.has(i) ? [violation(RIG, `${n.path}.id`, `part id '${n.id}' is used twice`)] : []),
    ...(n.depth > MAX_PART_DEPTH
      ? [violation(RIG, n.path, `groups nest deeper than ${String(MAX_PART_DEPTH)} levels`)]
      : []),
    ...(n.raw["el"] !== "group" && recordsOf(n.raw["children"]).length > 0
      ? [violation(RIG, `${n.path}.children`, "only a group part has children")]
      : []),
  ]);
}

/** O(anchors + links) Anchors ride parts that exist; links join anchors that exist. */
function rigViolations(p: Primitive, path: string, partIds: ReadonlySet<string>): Violation[] {
  const anchors = recordsOf(p["anchors"]);
  const anchorIds = new Set(anchors.map((a) => textOf(a["id"])));
  const missingPart = anchors.flatMap((a, k) =>
    partIds.has(textOf(a["part"]))
      ? []
      : [violation(RIG, `${path}.anchors[${String(k)}].part`, `no part '${textOf(a["part"])}'`)],
  );
  const missingAnchor = recordsOf(p["links"]).flatMap((l, k) =>
    (["from", "to"] as const).flatMap((end) =>
      anchorIds.has(textOf(l[end]))
        ? []
        : [violation(RIG, `${path}.links[${String(k)}].${end}`, `no anchor '${textOf(l[end])}'`)],
    ),
  );
  return [...missingPart, ...missingAnchor];
}

/** O(anchors + links) Ids of a rig's anchors and links. */
const rigIds = (p: Primitive): string[] =>
  [...recordsOf(p["anchors"]), ...recordsOf(p["links"])].map((r) => textOf(r["id"]));

/** An illustration's parts, anchors and links form one rig: unique ids, resolvable anchors and links, bounded nesting. */
export const illustrationRigResolves: Rule = {
  id: RIG,
  check: (spec) =>
    indexed(spec)
      .filter(({ p }) => p.type === "illustration")
      .flatMap(({ p, path }) => {
        const parts = partsOf(p, path);
        const ids = parts.map((n) => n.id);
        // A callout target names one thing: part ids (already unique) must not repeat as anchor or link ids.
        const names = [...new Set(ids), ...rigIds(p)];
        const again = repeatedAt(names);
        const shared = names
          .filter((_, i) => again.has(i))
          .map((id) => violation(RIG, path, `'${id}' names more than one part, anchor or link`));
        return [...partViolations(parts), ...rigViolations(p, path, new Set(ids)), ...shared];
      }),
};

const tooMany = (path: string, count: number, max: number, what: string): Violation[] =>
  count > max
    ? [violation(LIMITS, path, `${String(count)} ${what}, at most ${String(max)} allowed`)]
    : [];

/** O(parts + path chars) Path data outside the drawing commands, and parts or path characters past the totals. */
function limitViolations(parts: readonly TreeNode[], path: string): Violation[] {
  const { maxParts, maxPathChars, pathData } = ILLUSTRATION_LIMITS;
  const paths = parts.flatMap((n) => {
    const d = n.raw["d"];
    return typeof d === "string" ? [{ at: `${n.path}.d`, d }] : [];
  });
  const chars = paths.reduce((sum, { d }) => sum + d.length, 0);
  return [
    ...paths
      .filter(({ d }) => !pathData.test(d))
      .map(({ at }) =>
        violation(
          LIMITS,
          at,
          "path data may hold only the commands M L H V C S Q T A Z and numbers",
        ),
      ),
    ...tooMany(`${path}.parts`, parts.length, maxParts, "parts counting every group's children"),
    ...tooMany(`${path}.parts`, chars, maxPathChars, "characters of path data across all parts"),
  ];
}

/** An illustration stays within the limits the renderer can draw: path data, parts in total, path characters in total. */
export const illustrationWithinLimits: Rule = {
  id: LIMITS,
  check: (spec) =>
    indexed(spec)
      .filter(({ p }) => p.type === "illustration")
      .flatMap(({ p, path }) => limitViolations(partsOf(p, path), path)),
};

const LINE_NAME = /^L?(\d+)$/;

/** O(lines) Whether `piece` names a span of a code block, or a line (`L12` or `12`, numbered from `startLine`). */
function codeHas(p: Primitive, piece: string): boolean {
  if (recordsOf(p["spans"]).some((s) => s["id"] === piece)) return true;
  const n = Number(LINE_NAME.exec(piece)?.[1] ?? Number.NaN);
  const start = typeof p["startLine"] === "number" ? p["startLine"] : 1;
  return n >= start && n < start + textOf(p["text"]).split("\n").length;
}

/** O(pieces) Whether `piece` names something inside primitive `p`; types without addressable pieces have none. */
function hasPiece(p: Primitive, piece: string): boolean {
  switch (p.type) {
    case "illustration":
      return [...treeOf(p["parts"], "", MAX_PART_DEPTH).map((n) => n.id), ...rigIds(p)].includes(
        piece,
      );
    case "code":
      return codeHas(p, piece);
    case "table":
      return recordsOf(p["rows"]).some((row) => row["_id"] === piece);
    case "space3d":
      return treeOf(p["objects"], "", MAX_OBJECT_DEPTH).some((n) => n.id === piece);
    default:
      return false;
  }
}

const TARGETS = "callout-targets-resolve";

/** O(pieces) The target of one callout: `<primitive>` or `<primitive>.<piece>`, both existing. */
function targetViolations(
  target: string,
  path: string,
  byId: ReadonlyMap<string, Primitive>,
): Violation[] {
  const dot = target.indexOf(".");
  const owner = dot < 0 ? target : target.slice(0, dot);
  const piece = dot < 0 ? "" : target.slice(dot + 1);
  const p = byId.get(owner);
  if (!p) return [violation(TARGETS, path, `no primitive with id '${owner}'`)];
  if (piece === "" || hasPiece(p, piece)) return [];
  return [violation(TARGETS, path, `${p.type} '${owner}' has no '${piece}' to point at`)];
}

/** O(items x pieces) One callouts primitive: numbers used once, targets that exist. */
function calloutViolations(
  items: readonly Rec[],
  path: string,
  byId: ReadonlyMap<string, Primitive>,
): Violation[] {
  const numberOf = (it: Rec): string => (typeof it["n"] === "number" ? String(it["n"]) : "");
  const twice = repeatedAt(items.map(numberOf));
  return items.flatMap((it, k) => {
    const here = `${path}.items[${String(k)}]`;
    const n = numberOf(it);
    return [
      ...(twice.has(k) && n !== ""
        ? [violation(TARGETS, `${here}.n`, `callout ${n} is numbered twice`)]
        : []),
      ...targetViolations(textOf(it["target"]), `${here}.target`, byId),
    ];
  });
}

/** Every callout points at a primitive that exists, and at a piece that primitive has (an anchor, a line, a row...). */
export const calloutTargetsResolve: Rule = {
  id: TARGETS,
  check(spec: SceneSpec) {
    const byId = new Map(spec.primitives.map((p) => [p.id, p]));
    return indexed(spec)
      .filter(({ p }) => p.type === "callouts")
      .flatMap(({ p, path }) => calloutViolations(recordsOf(p["items"]), path, byId));
  },
};
