import { indexed, violation, type Primitive, type Rule, type Violation } from "../violation.js";
import { isRecord, MAX_OBJECT_DEPTH, recordsOf, repeatedAt, textOf, treeOf } from "./records.js";

const CODE = "code-lines-in-range";

/** O(spans) Spans on lines the text has, columns inside their line, ids used once. */
function spanViolations(p: Primitive, path: string, lines: readonly string[]): Violation[] {
  const spans = recordsOf(p["spans"]);
  const twice = repeatedAt(spans.map((s) => textOf(s["id"])));
  return spans.flatMap((s, k) => {
    const here = `${path}.spans[${String(k)}]`;
    const line = typeof s["line"] === "number" ? lines[s["line"] - 1] : undefined;
    if (line === undefined)
      return [violation(CODE, `${here}.line`, `the text has ${String(lines.length)} lines`)];
    const from = typeof s["from"] === "number" ? s["from"] : 0;
    const to = typeof s["to"] === "number" ? s["to"] : line.length;
    return [
      ...(twice.has(k) ? [violation(CODE, `${here}.id`, "span id is used twice")] : []),
      ...(from < to && to <= line.length
        ? []
        : [
            violation(
              CODE,
              here,
              `columns [${String(from)}, ${String(to)}) do not fit a line of ${String(line.length)}`,
            ),
          ]),
    ];
  });
}

/** O(listed lines) `focus` and `dim` lines (1-based in the text) the text has; expressions are checked elsewhere. */
function listedViolations(p: Primitive, path: string, count: number): Violation[] {
  return (["focus", "dim"] as const).flatMap((name) =>
    (Array.isArray(p[name]) ? (p[name] as unknown[]) : []).flatMap((v, k) =>
      typeof v !== "number" || (v >= 1 && v <= count)
        ? []
        : [
            violation(
              CODE,
              `${path}.${name}[${String(k)}]`,
              `line ${String(v)} is not in 1..${String(count)}`,
            ),
          ],
    ),
  );
}

/** O(selected) Selected ids name spans of the block. */
function selectedViolations(p: Primitive, path: string): Violation[] {
  const ids = new Set(recordsOf(p["spans"]).map((s) => textOf(s["id"])));
  const selected = p["selected"];
  const listed =
    typeof selected === "string"
      ? [selected]
      : Array.isArray(selected)
        ? (selected as unknown[])
        : [];
  return listed.flatMap((id) =>
    typeof id === "string" && !ids.has(id)
      ? [violation(CODE, `${path}.selected`, `no span '${id}'`)]
      : [],
  );
}

/** Spans, focus and dim lines of a code block exist in its text; selected spans exist. */
export const codeLinesInRange: Rule = {
  id: CODE,
  check: (spec) =>
    indexed(spec)
      .filter(({ p }) => p.type === "code")
      .flatMap(({ p, path }) => {
        const lines = textOf(p["text"]).split("\n");
        return [
          ...spanViolations(p, path, lines),
          ...listedViolations(p, path, lines.length),
          ...selectedViolations(p, path),
        ];
      }),
};

/** Mirrors contracts `sandbox.code`: at most 30 kB of module text, counted in UTF-8 bytes. */
export const MAX_SANDBOX_BYTES = 30_000;
const SANDBOX = "sandbox-runnable";

/** O(1) A fallback the widget can show: a sentence, or a layer-1 scene with primitives. */
function hasFallback(fallback: unknown): boolean {
  if (typeof fallback === "string") return fallback.trim() !== "";
  return (
    isRecord(fallback) && Array.isArray(fallback["primitives"]) && fallback["primitives"].length > 0
  );
}

/** A sandbox carries its code, small enough to ship, and a fallback for when it cannot run. */
export const sandboxRunnable: Rule = {
  id: SANDBOX,
  check: (spec) =>
    indexed(spec)
      .filter(({ p }) => p.type === "sandbox")
      .flatMap(({ p, path }) => {
        const bytes = new TextEncoder().encode(textOf(p["code"])).length;
        return [
          ...(bytes === 0
            ? [violation(SANDBOX, `${path}.code`, "a sandbox needs its module code")]
            : []),
          ...(bytes > MAX_SANDBOX_BYTES
            ? [
                violation(
                  SANDBOX,
                  `${path}.code`,
                  `code is ${String(bytes)} bytes, at most ${String(MAX_SANDBOX_BYTES)}`,
                ),
              ]
            : []),
          ...(hasFallback(p["fallback"])
            ? []
            : [
                violation(
                  SANDBOX,
                  `${path}.fallback`,
                  "a sandbox needs a fallback: a sentence or a layer-1 scene",
                ),
              ]),
        ];
      }),
};

/** Mirrors contracts `space3d.objects`: at most 400 objects in total, group children included. */
export const MAX_SPACE_OBJECTS = 400;
const SPACE = "space3d-objects-valid";

/** O(bonds) Bonds join two different atoms the molecule has. */
function bondViolations(raw: Readonly<Record<string, unknown>>, path: string): Violation[] {
  const atoms = recordsOf(raw["atoms"]).length;
  const bonds = Array.isArray(raw["bonds"]) ? (raw["bonds"] as unknown[]) : [];
  return bonds.flatMap((bond, k) => {
    const [i, j] = Array.isArray(bond) ? (bond as unknown[]) : [];
    const ok = typeof i === "number" && typeof j === "number" && i !== j && i < atoms && j < atoms;
    return ok
      ? []
      : [
          violation(
            SPACE,
            `${path}.bonds[${String(k)}]`,
            `a bond joins two of the ${String(atoms)} atoms`,
          ),
        ];
  });
}

/** Object ids are unique across groups, only groups have children, bonds join atoms that exist, 400 objects at most. */
export const space3dObjectsValid: Rule = {
  id: SPACE,
  check: (spec) =>
    indexed(spec)
      .filter(({ p }) => p.type === "space3d")
      .flatMap(({ p, path }) => {
        const objects = treeOf(p["objects"], `${path}.objects`, MAX_OBJECT_DEPTH);
        const twice = repeatedAt(objects.map((n) => n.id));
        const each = objects.flatMap((n, i) => [
          ...(twice.has(i)
            ? [violation(SPACE, `${n.path}.id`, `object id '${n.id}' is used twice`)]
            : []),
          ...(n.raw["shape"] !== "group" && recordsOf(n.raw["children"]).length > 0
            ? [violation(SPACE, `${n.path}.children`, "only a group object has children")]
            : []),
          ...bondViolations(n.raw, n.path),
        ]);
        const total =
          objects.length > MAX_SPACE_OBJECTS
            ? [
                violation(
                  SPACE,
                  `${path}.objects`,
                  `${String(objects.length)} objects, at most ${String(MAX_SPACE_OBJECTS)}`,
                ),
              ]
            : [];
        return [...each, ...total];
      }),
};
