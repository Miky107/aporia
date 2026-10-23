import { describe, expect, it } from "vitest";
import { createContext } from "../../context.js";
import { paintNode } from "../../paint.js";
import { renderScene, type RenderOptions } from "../../render.js";
import { loadedRenderers } from "../../renderers.js";
import { toSvgString } from "../../vdom/index.js";
import { HINGE, hingeScene } from "./hinge.harness.js";
import { springPoints } from "./rig.js";

const paint = (
  primitives: Record<string, unknown>[],
  angle: number,
  options: RenderOptions = {},
) => {
  const result = renderScene(hingeScene(...primitives), {
    width: 480,
    height: 300,
    ...options,
    params: { angle },
  });
  return { result, svg: toSvgString(result.tree) };
};

const long = { el: "path", d: `M0 0 ${"L1 1 ".repeat(3000)}` };
const group = (i: number) => ({
  id: `g${String(i)}`,
  el: "group",
  children: [0, 1, 2, 3].map((j) => ({ id: `c${String(i)}-${String(j)}`, el: "circle", r: 1 })),
});

/** Rigs past each renderer limit: what core reports and what the renderer's own guard throws. */
const OVER_LIMITS = [
  {
    extra: [{ id: "bad", el: "path", d: "M0 0 X10 10" }],
    reason: /^primitives\[0\]\.parts\[4\]\.d: path data/,
    failure: /bad: path data/,
  },
  {
    extra: [1, 2, 3, 4].map((i) => ({ ...long, id: `long${String(i)}` })),
    reason: /^primitives\[0\]\.parts: \d+ characters of path data/,
    failure: /characters of path data/,
  },
  {
    extra: Array.from({ length: 40 }, (_, i) => group(i)),
    reason: /^primitives\[0\]\.parts: \d+ parts counting/,
    failure: /more than 150 parts/,
  },
];

/** The `transform` of the node carrying `attr="value"`. */
const transformOf = (svg: string, attr: string): string | undefined =>
  new RegExp(`${attr}[^>]*transform="([^"]+)"`).exec(svg)?.[1];

describe("illustration rig", () => {
  it("keeps authored part names on the actual SVG marks for hover and selection", () => {
    const svg = paint([HINGE], 30).svg;
    expect(svg).toContain('data-part="frame" aria-label="Frame"');
    expect(svg).toContain('data-part="handle" aria-label="Handle"');
  });
  it("matches the golden", async () => {
    await expect(paint([HINGE], 30).svg).toMatchFileSnapshot("__golden__/hinge.svg");
  });

  it("turns a group with its params and keeps its children inside it", () => {
    const { result, svg } = paint([HINGE], 90);
    expect(result.degradation.rung).toBe("none");
    expect(transformOf(svg, 'data-part="leaf"')).toMatch(
      /^matrix\(0(\.0+)?,-1(\.0+)?,1(\.0+)?,0(\.0+)?,/,
    );
    expect(svg).toContain('data-part="door"');
    expect(paint([HINGE], 0).svg).not.toMatch(/data-part="leaf"[^>]*transform=/);
  });

  it("derives the leaves drawn and the ones held back, and describes them", () => {
    const { result } = paint([HINGE], 10);
    expect(result.derived["hinge"]).toEqual({ parts: 4, hidden: 1 });
    expect(result.a11yText).toContain("Illustration with 4 parts");
    const answered = paint([HINGE], 10, { revealed: ["answer"] });
    expect(answered.result.derived["hinge"]).toEqual({ parts: 5, hidden: 0 });
    expect(answered.svg).toContain('data-part="stop"');
  });
});

describe("illustration ghosts", () => {
  it("draws the moved parts' own outlines where they were at rest, faint and decorative, and none at rest or when off", () => {
    const [, attrs = "", shapes = ""] =
      /<g data-layer="ghost"([^>]*)>(.*?)<\/g>/.exec(paint([HINGE], 45).svg) ?? [];
    expect(attrs).toContain('aria-hidden="true"');
    expect(attrs).toContain('pointer-events="none"');
    expect(attrs).toMatch(
      /fill="none" stroke="var\(--scene-text-muted[^"]*"[^>]*stroke-dasharray="5 4"/,
    );
    expect(Number(/ opacity="([\d.]+)"/.exec(attrs)?.[1])).toBeLessThan(0.5);
    expect(shapes).toBe(
      '<rect data-ghost="door" x="95" y="132" width="260" height="16"/><circle data-ghost="handle" cx="330" cy="140" r="6"/>',
    );
    expect(shapes).not.toContain("data-part");
    expect(paint([HINGE], 0).svg).not.toContain("data-ghost");
    expect(paint([{ ...HINGE, showGhost: "$angle > 80" }], 45).svg).not.toContain("data-ghost");
  });

  it("puts the ghost on the rest pose and its pivot when the scene starts turned, and follows a reshaped part", () => {
    const from20 = (props: Record<string, unknown>, angle: number): string => {
      const scene = hingeScene(props);
      const model = {
        ...(scene["model"] as Record<string, unknown>),
        params: { angle: { init: 20, range: [0, 90], step: 1 } },
      };
      return toSvgString(
        renderScene({ ...scene, model }, { width: 480, height: 300, params: { angle } }).tree,
      );
    };
    expect(from20(HINGE, 20)).not.toContain("data-ghost");
    const atRest = transformOf(from20(HINGE, 20), 'data-part="leaf"');
    expect(atRest).toMatch(/^matrix\(/);
    expect(transformOf(from20(HINGE, 60), 'data-ghost="door"')).toBe(atRest);
    const gauge = {
      id: "gauge",
      el: "rect",
      x: 20,
      y: 250,
      width: "$angle * 2",
      height: 6,
      ghost: true,
    };
    const grown = from20({ ...HINGE, parts: [...HINGE.parts, gauge] }, 60);
    expect(grown).toMatch(/data-ghost="gauge" x="20" y="250" width="40" height="6"\/>/);
    expect(grown).toMatch(/data-part="gauge" x="20" y="250" width="120"/);
  });
});

describe("illustration links and materials", () => {
  it("redraws a spring between anchors that follow their part, in a tone that follows the params", () => {
    const pointsAt = (angle: number): string =>
      /data-link="closer"[^>]*points="([^"]+)"/.exec(paint([HINGE], angle).svg)?.[1] ?? "";
    expect(pointsAt(0).split(" ")).toHaveLength(
      springPoints({ x: 0, y: 0 }, { x: 1, y: 0 }, undefined, 1).length,
    );
    expect(pointsAt(30)).not.toBe(pointsAt(0));
    expect(paint([HINGE], 30).svg).toMatch(/data-link="closer"[^>]*--scene-mat-steel-lo/);
    expect(paint([HINGE], 70).svg).toMatch(/data-link="closer"[^>]*--scene-tension,/);
  });

  it("paints closed shapes with the themed ramp of their material and fits the drawing inside the region", () => {
    const { svg } = paint([HINGE], 0);
    expect(svg).toContain('id="ill-hinge-mat-wood"');
    expect(svg).toContain("--scene-mat-wood-hi");
    expect(svg).not.toContain('id="ill-hinge-mat-tension"');
    const fit = /data-primitive="illustration"[^]*?<g transform="matrix\(([^)]+)\)"/
      .exec(svg)?.[1]
      ?.split(",")
      .map(Number);
    const [scale = 0, , , , dx = 0, dy = 0] = fit ?? [];
    expect(dx).toBeGreaterThanOrEqual(0);
    expect(dy).toBeGreaterThanOrEqual(0);
    expect(dx + 400 * scale).toBeLessThanOrEqual(480);
    expect(dy + 300 * scale).toBeLessThanOrEqual(300 - 22);
    expect(svg).toContain("Door hinge seen from above.");
  });
});

describe("illustration limits and fallback", () => {
  it("refuses rigs it cannot draw", () => {
    const nest = (depth: number): Record<string, unknown> =>
      depth === 0
        ? { id: "x", el: "circle", r: 1 }
        : { id: `g${String(depth)}`, el: "group", children: [nest(depth - 1)] };
    const deep = nest(6);
    const cases = [
      { ...HINGE, parts: [...HINGE.parts, deep] },
      { ...HINGE, anchors: [{ id: "lost", part: "nothing", at: [0, 0] }] },
      { ...HINGE, parts: [{ id: "p", el: "path", d: "M0 0 L10 10 <script>" }] },
    ];
    for (const props of cases) {
      const { result, svg } = paint([props], 0);
      expect(result.degradation.rung).not.toBe("none");
      expect(svg).not.toContain('data-primitive="illustration"');
    }
  });

  it("is refused by core past the renderer's limits, with the path to fix", () => {
    for (const { extra, reason } of OVER_LIMITS) {
      const { result, svg } = paint([{ ...HINGE, parts: [...HINGE.parts, ...extra] }], 0);
      expect(result.degradation.rung).toBe("text");
      expect(result.degradation.reasons[0]).toMatch(reason);
      expect(svg).not.toContain('data-primitive="illustration"');
    }
  });

  it("falls back to its parts table when its own guard trips on props core never checked", () => {
    for (const { extra, failure } of OVER_LIMITS) {
      const props = { ...HINGE, parts: [...HINGE.parts, ...extra] };
      const ctx = createContext({
        model: { kind: "custom", checks: [] },
        props: [props],
        params: { angle: 0 },
        width: 480,
        height: 300,
        reducedMotion: false,
      });
      const piece = paintNode(props, ctx, loadedRenderers());
      const svg = piece.nodes.map((node) => toSvgString(node)).join("");
      expect(piece.replaced).toBe("hinge: illustration -> table");
      expect(piece.failure).toMatch(failure);
      expect(svg).toContain('data-primitive="table"');
      expect(svg).toContain(">Frame<");
      expect(svg).not.toContain('data-primitive="illustration"');
    }
  });
});

describe("illustration fills", () => {
  it("lays a hatch over a shape that asks for one, and sets paper text white on a dark fill", () => {
    const cut = {
      id: "cut",
      el: "rect",
      x: 10,
      y: 10,
      width: 60,
      height: 30,
      material: "accent",
      pattern: "hatch",
    };
    const label = { id: "tag", el: "text", x: 20, y: 30, text: "Cut", tone: "paper" };
    const { svg } = paint([{ ...HINGE, parts: [...HINGE.parts, cut, label] }], 0);
    expect(svg).toContain('id="ill-hinge-hatch"');
    expect(svg).toContain('fill="url(#ill-hinge-hatch)"');
    expect(svg).toMatch(/fill="var\(--scene-mat-paper-hi, #ffffff\)"[^>]*>Cut</);
    expect(paint([HINGE], 0).svg).not.toContain("hatch");
  });
});
