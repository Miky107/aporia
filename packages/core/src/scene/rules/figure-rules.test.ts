import { describe, expect, it } from "vitest";
import type { SceneSpec } from "../../contracts.js";
import { ILLUSTRATION_LIMITS, validateScene } from "../index.js";
import { editing, figureSpec } from "../testing/figure-fixtures.js";
import { catalog } from "../testing/fixtures.js";

/** `rule: path` of every violation, for compact assertions. */
const found = (spec: SceneSpec): string[] =>
  validateScene(spec, catalog).violations.map((v) => `${v.rule}: ${v.path}`);
const rulesOf = (spec: SceneSpec): string[] =>
  validateScene(spec, catalog).violations.map((v) => v.rule);

const notes = (...items: Record<string, unknown>[]): SceneSpec =>
  editing("notes", (p) => ({ ...p, items }));
const item = (n: number, target: string): Record<string, unknown> => ({ n, target, label: "Note" });

describe("figure rules — illustration", () => {
  it("accepts the contract examples composed with callouts into them", () => {
    expect(validateScene(figureSpec, catalog)).toEqual({ ok: true, violations: [] });
  });

  it("checks the rig: nested ids, depth, children of leaves, anchors and links", () => {
    const nest = (depth: number): Record<string, unknown> =>
      depth === 0
        ? { id: "deep", el: "rect", x: 0, y: 0, width: 1, height: 1 }
        : { id: `g${String(depth)}`, el: "group", children: [nest(depth - 1)] };
    const spec = editing("hinge", (p) => ({
      ...p,
      parts: [
        { id: "door", el: "group", children: [{ id: "door", el: "circle", cx: 1, cy: 1, r: 1 }] },
        {
          id: "leafy",
          el: "rect",
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          children: [{ id: "x", el: "rect" }],
        },
        nest(5),
      ],
      anchors: [{ id: "deep", part: "nope", at: [0, 0] }],
      links: [{ id: "l", from: "deep", to: "gone" }],
    }));
    expect(found(spec).filter((f) => f.startsWith("illustration-rig-resolves"))).toEqual([
      "illustration-rig-resolves: primitives[0].parts[0].children[0].id",
      "illustration-rig-resolves: primitives[0].parts[1].children",
      "illustration-rig-resolves: primitives[0].parts[2].children[0].children[0].children[0].children[0].children[0]",
      "illustration-rig-resolves: primitives[0].anchors[0].part",
      "illustration-rig-resolves: primitives[0].links[0].to",
      "illustration-rig-resolves: primitives[0]",
    ]);
  });
});

describe("figure rules — illustration limits the renderer can draw", () => {
  const withParts = (...extra: Record<string, unknown>[]): SceneSpec =>
    editing("hinge", (p) => ({ ...p, parts: [...(p["parts"] as unknown[]), ...extra] }));
  const limits = (spec: SceneSpec): string[] =>
    validateScene(spec, catalog)
      .violations.filter((v) => v.rule === "illustration-within-limits")
      .map((v) => `${v.path}: ${v.message}`);
  const path = (id: string, d: string): Record<string, unknown> => ({ id, el: "path", d });
  const group = (id: string, size: number): Record<string, unknown> => ({
    id,
    el: "group",
    children: Array.from({ length: size }, (_, k) => ({
      id: `${id}-${String(k)}`,
      el: "circle",
      r: 1,
    })),
  });
  const segments = (n: number): string => `M0 0${" L1 1".repeat(n)}`;

  it("names the part whose path data holds anything but drawing commands and numbers", () => {
    expect(limits(withParts(group("g", 1), { ...path("p", "M0 0 L1 1"), d: 12 }))).toEqual([]);
    const nested = { id: "g", el: "group", children: [path("p", "M0 0 L9 9 url(#x)")] };
    const parts = (withParts(nested).primitives[0] as Record<string, unknown>)[
      "parts"
    ] as unknown[];
    expect(limits(withParts(nested))).toEqual([
      `primitives[0].parts[${String(parts.length - 1)}].children[0].d: path data may hold only the commands M L H V C S Q T A Z and numbers`,
    ]);
  });

  it("counts every group's children against the total of parts", () => {
    const count = (parts: unknown): number =>
      (parts as Record<string, unknown>[]).reduce((n, p) => n + 1 + count(p["children"] ?? []), 0);
    const own = count((withParts().primitives[0] as Record<string, unknown>)["parts"]);
    const room = ILLUSTRATION_LIMITS.maxParts - own;
    expect(limits(withParts(group("g", room - 1)))).toEqual([]);
    expect(limits(withParts(group("g", room)))).toEqual([
      `primitives[0].parts: ${String(ILLUSTRATION_LIMITS.maxParts + 1)} parts counting every group's children, at most 150 allowed`,
    ]);
  });

  it("adds up path data across parts, each part short enough on its own", () => {
    const long = segments(3000);
    expect(long.length).toBeLessThan(20_000);
    const four = [1, 2, 3, 4].map((k) => path(`p${String(k)}`, long));
    expect(limits(withParts(...four.slice(0, 3)))).toEqual([]);
    expect(limits(withParts(...four))).toEqual([
      `primitives[0].parts: ${String(4 * long.length)} characters of path data across all parts, at most 60000 allowed`,
    ]);
  });
});

describe("figure rules — callouts", () => {
  it("resolves callout targets by the owner's type", () => {
    const ok = notes(
      item(1, "hinge"),
      item(2, "hinge.closer"),
      item(3, "hinge.handle"),
      item(4, "bs.9"),
      item(5, "s3.f"),
      item(6, "sim"),
    );
    expect(rulesOf(ok)).not.toContain("callout-targets-resolve");
    const bad = notes(
      item(1, "nobody.x"),
      item(2, "bs.L10"),
      item(3, "bs.L0"),
      item(4, "s3.ghost"),
      item(5, "sim.canvas"),
      item(5, "hinge.nowhere"),
    );
    expect(found(bad).filter((f) => f.startsWith("callout-targets-resolve"))).toEqual([
      "callout-targets-resolve: primitives[4].items[0].target",
      "callout-targets-resolve: primitives[4].items[1].target",
      "callout-targets-resolve: primitives[4].items[2].target",
      "callout-targets-resolve: primitives[4].items[3].target",
      "callout-targets-resolve: primitives[4].items[4].target",
      "callout-targets-resolve: primitives[4].items[5].n",
      "callout-targets-resolve: primitives[4].items[5].target",
    ]);
  });

  it("numbers code lines from startLine and finds table rows by _id", () => {
    const shifted = editing("bs", (p) => ({ ...p, startLine: 10 }));
    const at = (target: string): SceneSpec => ({
      ...shifted,
      primitives: shifted.primitives.map((p) =>
        p.id === "notes" ? { ...p, items: [item(1, target)] } : p,
      ),
    });
    expect(rulesOf(at("bs.L18"))).not.toContain("callout-targets-resolve");
    expect(rulesOf(at("bs.L19"))).toContain("callout-targets-resolve");
    expect(rulesOf(at("bs.L9"))).toContain("callout-targets-resolve");
    const table = {
      type: "table",
      id: "t",
      columns: [{ key: "a", label: "A" }],
      rows: [{ _id: "r1", a: 1 }],
    };
    const withTable = (target: string): SceneSpec => ({
      ...figureSpec,
      primitives: [
        ...figureSpec.primitives.filter((p) => p.id !== "notes"),
        table,
        { type: "callouts", id: "notes", items: [item(1, target)] },
      ],
    });
    expect(rulesOf(withTable("t.r1"))).not.toContain("callout-targets-resolve");
    expect(rulesOf(withTable("t.r2"))).toContain("callout-targets-resolve");
  });
});

describe("figure rules — code and sandbox", () => {
  it("keeps code spans, focus, dim and selected inside the text", () => {
    const spec = editing("bs", (p) => ({
      ...p,
      spans: [
        { id: "middle", line: 4, from: 8, to: 28 },
        { id: "middle", line: 1, from: 4, to: 99 },
        { id: "empty", line: 2, from: 5, to: 5 },
      ],
      focus: [0, "$step"],
      dim: [10],
      selected: ["middle", "nope"],
    }));
    expect(found(spec).filter((f) => f.startsWith("code-lines-in-range"))).toEqual([
      "code-lines-in-range: primitives[1].spans[1].id",
      "code-lines-in-range: primitives[1].spans[1]",
      "code-lines-in-range: primitives[1].spans[2]",
      "code-lines-in-range: primitives[1].focus[0]",
      "code-lines-in-range: primitives[1].dim[0]",
      "code-lines-in-range: primitives[1].selected",
    ]);
  });

  it("requires sandbox code within 30 kB of UTF-8 and a usable fallback", () => {
    const wide = `export default function setup(ctx) { ctx.note("${"é".repeat(15_000)}"); }`;
    const failing = (patch: Record<string, unknown>): string[] =>
      found(editing("sim", (p) => ({ ...p, ...patch }))).filter((f) =>
        f.startsWith("sandbox-runnable"),
      );
    expect(failing({ code: wide })).toEqual(["sandbox-runnable: primitives[3].code"]);
    expect(failing({ fallback: { version: "1", primitives: [] } })).toEqual([
      "sandbox-runnable: primitives[3].fallback",
    ]);
    expect(failing({ fallback: { primitives: [{ type: "text-frame", id: "t" }] } })).toEqual([]);
    const bare = (p: Record<string, unknown>): Record<string, unknown> =>
      Object.fromEntries(Object.entries(p).filter(([k]) => k !== "code" && k !== "fallback"));
    expect(found(editing("sim", bare)).filter((f) => f.startsWith("sandbox-runnable"))).toEqual([
      "sandbox-runnable: primitives[3].code",
      "sandbox-runnable: primitives[3].fallback",
    ]);
  });
});

describe("figure rules — space3d", () => {
  it("keeps space3d ids unique across groups, children on groups and bonds on atoms", () => {
    const spec = editing("s3", (p) => ({
      ...p,
      objects: [
        { id: "arm", shape: "group", children: [{ id: "tibia", shape: "box" }] },
        { id: "tibia", shape: "sphere", children: [{ id: "c", shape: "box" }] },
        {
          id: "mol",
          shape: "molecule",
          atoms: [
            { el: "H", pos: [0, 0, 0] },
            { el: "O", pos: [1, 0, 0] },
          ],
          bonds: [
            [0, 1],
            [1, 1],
            [0, 2],
          ],
        },
      ],
    }));
    expect(found(spec).filter((f) => f.startsWith("space3d-objects-valid"))).toEqual([
      "space3d-objects-valid: primitives[2].objects[1].id",
      "space3d-objects-valid: primitives[2].objects[1].children",
      "space3d-objects-valid: primitives[2].objects[2].bonds[1]",
      "space3d-objects-valid: primitives[2].objects[2].bonds[2]",
    ]);
    const many = editing("s3", (p) => ({
      ...p,
      objects: [
        {
          id: "all",
          shape: "group",
          children: Array.from({ length: 400 }, (_, i) => ({ id: `o${String(i)}`, shape: "box" })),
        },
      ],
    }));
    expect(found(many)).toContain("space3d-objects-valid: primitives[2].objects");
  });
});

describe("figure rules — expressions nested in parts, objects and items", () => {
  it("parses nested expressions and resolves their params", () => {
    const hinge = editing("hinge", (p) => ({
      ...p,
      parts: [
        {
          id: "arm",
          el: "rect",
          x: "$nope",
          y: 0,
          width: "2 *",
          height: 1,
          transform: { about: [0, "$angle + $gone"] },
        },
      ],
      anchors: [],
      links: [],
    }));
    expect(found(hinge).filter((f) => !f.startsWith("callout"))).toEqual([
      "prop-expr-parses: primitives[0].parts[0].width",
      "params-declared: primitives[0].parts[0].x",
      "params-declared: primitives[0].parts[0].transform.about[1]",
    ]);
    const states = notes({
      n: 1,
      target: "hinge",
      label: "Leaf",
      state: "$lost > 1 ? 'a' : $angle > 2 ? 'b' : 'c'",
    });
    expect(found(states)).toEqual(["params-declared: primitives[4].items[0].state"]);
    const space = editing("s3", (p) => ({
      ...p,
      objects: [{ id: "s", shape: "surface", z: "x * y + $tilt", xRange: [0, 1], yRange: [0, 1] }],
    }));
    expect(found(space).filter((f) => !f.startsWith("callout"))).toEqual([
      "params-declared: primitives[2].objects[0].z",
    ]);
    expect(found(editing("bs", (p) => ({ ...p, focus: ["$later"] })))).toEqual([
      "params-declared: primitives[1].focus[0]",
    ]);
  });
});
