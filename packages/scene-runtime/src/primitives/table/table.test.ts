import { describe, expect, it } from "vitest";
import { createLocale } from "../../i18n/locale.js";
import type { Props } from "../../props/read.js";
import type { VNode } from "../../vdom/index.js";
import { contextFor, draw, outOfBounds } from "../text-structure.harness.js";
import { rowBoxOf } from "./geometry.js";
import { table } from "./index.js";
import { rowTone, sealText } from "./marks.js";

const readings: Props = {
  type: "table",
  id: "t",
  columns: [
    { key: "step", label: "Step" },
    { key: "volts", label: "Voltage", unit: "V" },
  ],
  rows: [
    { _id: "r1", step: 1, volts: 4.5, _prov: "measured" },
    { _id: "r2", step: 2, volts: 3.9, _prov: "person" },
    { _id: "r3", step: 3, volts: 3.1, _prov: "computed" },
    { step: 4, volts: 2.6 },
  ],
  diffFrom: ["r1"],
};

const find = (node: VNode, test: (n: VNode) => boolean): VNode[] => [
  ...(test(node) ? [node] : []),
  ...node.children.flatMap((c) => (typeof c === "string" ? [] : find(c, test))),
];

const texts = (node: VNode): string[] =>
  find(node, (n) => n.tag === "text").map((n) =>
    n.children.filter((c) => typeof c === "string").join(""),
  );

describe("table provenance and diff", () => {
  it("adds an origin column whose seals pair a glyph with a word", () => {
    const { nodes } = draw(table, [readings], 0);
    const shown = texts(nodes[0] as VNode);
    expect(shown).toContain("Origin");
    expect(shown).toContain("◆ measured");
    expect(shown).toContain("● you said");
    expect(shown).toContain("▲ computed");
    expect(outOfBounds(nodes[0] as VNode, 480, 220)).toEqual([]);
  });

  it("reads the seal word from the host's translations", () => {
    const es = createLocale("es", { "prov.measured": "medido" });
    expect(sealText("measured", es)).toBe("◆ medido");
  });

  it("marks the rows new against diffFrom once, with a plus that does not rest on colour", () => {
    const { nodes } = draw(table, [readings], 0);
    const root = nodes[0] as VNode;
    const marked = find(root, (n) => n.attrs["data-new"] !== undefined);
    expect(marked.map((n) => n.attrs["data-new"])).toEqual(["r2", "r3"]);
    expect(
      marked.every((n) => n.children.some((c) => typeof c !== "string" && c.tag === "animate")),
    ).toBe(true);
    expect(texts(root).filter((t) => t === "+")).toHaveLength(2);
  });

  it("holds the wash still under reduced motion and leaves plain tables untouched", () => {
    const ctx = { ...contextFor([readings], 480, 220), reducedMotion: true };
    const still = find(table.render(readings, ctx)[0] as VNode, (n) => n.tag === "animate");
    expect(still).toEqual([]);
    const plain = { ...readings, rows: [{ step: 1, volts: 4.5 }], diffFrom: undefined };
    const shown = texts(draw(table, [plain], 0).nodes[0] as VNode);
    expect(shown).not.toContain("Origin");
    expect(shown).not.toContain("+");
  });

  it("boxes a displayed row by id for callouts", () => {
    const sorted = { ...readings, sortBy: "volts" };
    const ctx = contextFor([sorted], 480, 220);
    expect(rowBoxOf(sorted, "r3", ctx)).toEqual({ x: 6, y: 48, w: 468, h: 22 });
    expect(rowBoxOf(sorted, "nothing", ctx)).toBeUndefined();
    expect(rowBoxOf(sorted, "r1", contextFor([sorted], 480, 80))).toBeUndefined();
  });

  it("paints a row by its tone, or by a condition on the params", () => {
    const evaluate = (source: string): number => (source === "$loss < 0.5" ? 1 : Number.NaN);
    expect(rowTone({}, evaluate)).toBe("ink");
    expect(rowTone({ _tone: "tension" }, evaluate)).toBe("tension");
    const passes = { _tone: "tension", _toneWhen: { when: "$loss < 0.5", then: "accent" } };
    expect(rowTone(passes, evaluate)).toBe("accent");
    const unreadable = { _tone: "tension", _toneWhen: { when: "$gone", then: "accent" } };
    expect(rowTone(unreadable, evaluate)).toBe("tension");
  });
});
