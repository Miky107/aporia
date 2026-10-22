import { beforeAll, describe, expect, it } from "vitest";
import { createContext } from "../../context.js";
import { RenderError, type Props } from "../../props/read.js";
import { loadAllRenderers } from "../../renderers.js";
import { displayProblems } from "../../scene/display.js";
import { sharedArea, textBoxes } from "../../scene/text-boxes.js";
import { h, toSvgString, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { tableFallback } from "./degrade.js";
import { assembly } from "./index.js";

const SIZE = { width: 640, height: 400 };

/** A generic two-segment linkage: a fixed base, an arm on a hinge, a forearm chained to it and a strap across the hinge. */
const linkage: Props = {
  type: "assembly",
  id: "linkage",
  pieces: [
    {
      id: "base",
      label: "Fixed segment",
      material: "bone",
      points: [
        [40, 6],
        [52, 6],
        [53, 50],
        [47, 56],
        [41, 50],
      ],
    },
    {
      id: "moving",
      label: "Moving segment",
      material: "bone",
      points: [
        [41, 58],
        [53, 58],
        [52, 96],
        [42, 96],
      ],
      joint: "hinge",
    },
    {
      id: "tip",
      label: "End piece",
      material: "cartilage",
      shape: "ellipse",
      center: [47, 98],
      radii: [6, 3],
      joint: "end",
    },
    {
      id: "strap",
      label: "Strap",
      shape: "band",
      material: "muscle",
      from: [56, 40],
      to: [54, 70],
      toJoint: "hinge",
      rest: 32,
      width: 2.5,
    },
    {
      id: "rest",
      label: "Rest position",
      material: "ghost",
      points: [
        [41, 58],
        [53, 58],
        [52, 96],
        [42, 96],
      ],
    },
    {
      id: "channel",
      label: "Channel",
      shape: "tube",
      material: "fluid",
      points: [
        [56, 10],
        [60, 40],
        [58, 70],
      ],
      width: 2,
      active: "$angle > 30",
      activeTone: "accent",
    },
  ],
  joints: [
    { id: "hinge", value: "$angle", pivot: [47, 57], min: 0, max: 90 },
    {
      id: "end",
      kind: "slide",
      value: 0.5,
      path: [
        [0, 0],
        [0, 4],
      ],
      parent: "hinge",
    },
  ],
  callouts: [
    { target: "base" },
    { target: "moving", variants: [{ when: "$angle > 60", text: "Moving segment, fully bent" }] },
    { target: "strap" },
    { target: "channel" },
  ],
  flows: [{ along: "channel", count: 3 }],
  notes: [{ text: "front", at: [70, 4] }],
};

const ctxFor = (params: Record<string, number>, reducedMotion = false): RenderCtx =>
  createContext({
    model: { kind: "custom", checks: [] },
    props: [linkage],
    params,
    width: SIZE.width,
    height: SIZE.height,
    reducedMotion,
  });

const render = (
  props: Props,
  params: Record<string, number> = { angle: 0 },
  reducedMotion = false,
): VNode => {
  const [root] = assembly.render(props, ctxFor(params, reducedMotion));
  if (!root) throw new Error("nothing drawn");
  return root;
};

const svgOf = (node: VNode): string =>
  toSvgString(h("svg", { xmlns: "http://www.w3.org/2000/svg", ...SIZE }, [node]));

function find(node: VNode, test: (n: VNode) => boolean, out: VNode[] = []): VNode[] {
  if (test(node)) out.push(node);
  for (const c of node.children) if (typeof c !== "string") find(c, test, out);
  return out;
}

const piece = (root: VNode, id: string): VNode | undefined =>
  find(root, (n) => n.attrs["data-piece"] === id)[0];
const styleOf = (n: VNode | undefined): string => String(n?.attrs["style"] ?? "");

describe("assembly", () => {
  it("draws shaded pieces with gradients, a shadow and a dashed ghost", () => {
    const svg = svgOf(render(linkage));
    expect(svg).toContain('data-primitive="assembly"');
    expect(svg).toContain("linearGradient");
    expect(svg).toContain("feDropShadow");
    expect(svg).toContain("var(--scene-mat-bone-hi, #fffdf8)");
    expect(
      find(
        piece(render(linkage), "rest") as VNode,
        (n) => n.attrs["stroke-dasharray"] !== undefined,
      ),
    ).toHaveLength(1);
  });

  it("rotates a piece with its joint and keeps the chained child following it", () => {
    const still = render(linkage, { angle: 0 });
    const bent = render(linkage, { angle: 45 });
    expect(styleOf(piece(still, "moving"))).not.toContain("transform:");
    expect(styleOf(piece(bent, "moving"))).toContain("transform:matrix(");
    expect(styleOf(piece(bent, "tip"))).toContain("transform:matrix(");
    expect(styleOf(piece(bent, "tip"))).not.toBe(styleOf(piece(still, "tip")));
  });

  it("clamps a joint to its limits", () => {
    expect(styleOf(piece(render(linkage, { angle: 400 }), "moving"))).toBe(
      styleOf(piece(render(linkage, { angle: 90 }), "moving")),
    );
  });

  it("pulls a band taut (tension) as its ends separate, and lets it sag otherwise", () => {
    expect(assembly.derive(linkage, ctxFor({ angle: 0 }))["taut"]).toBe(0);
    expect(assembly.derive(linkage, ctxFor({ angle: 90 }))["taut"]).toBe(1);
    expect(svgOf(render(linkage, { angle: 0 }))).toMatch(/d="M[\d.,]+Q/);
    expect(svgOf(render(linkage, { angle: 90 }))).toContain("--scene-mat-tension-mid");
  });

  it("switches a piece to its active tone and a callout to its variant from param expressions", () => {
    expect(assembly.derive(linkage, ctxFor({ angle: 10 }))["active"]).toBe(0);
    expect(assembly.derive(linkage, ctxFor({ angle: 70 }))["active"]).toBe(1);
    expect(svgOf(render(linkage, { angle: 70 }))).toContain("bent");
    expect(svgOf(render(linkage, { angle: 10 }))).not.toContain("bent");
  });
});

describe("assembly callouts and flows", () => {
  it("places numbered callouts in side columns without overlap and inside the canvas", () => {
    for (const angle of [0, 45, 90]) {
      const root = render(linkage, { angle });
      const boxes = textBoxes(root);
      for (const b of boxes) {
        expect(b.x).toBeGreaterThanOrEqual(-2);
        expect(b.x + b.w).toBeLessThanOrEqual(SIZE.width + 2);
      }
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++)
          expect(
            sharedArea(boxes[i] as never, boxes[j] as never),
            `${String(boxes[i]?.text)} / ${String(boxes[j]?.text)}`,
          ).toBe(0);
      expect(find(root, (n) => n.attrs["data-callout"] !== undefined)).toHaveLength(4);
    }
  });

  it("moves particles along a flow only when motion is allowed; arrows carry it otherwise", () => {
    expect(svgOf(render(linkage, { angle: 0 }, false))).toContain("animateMotion");
    const still = render(linkage, { angle: 0 }, true);
    expect(svgOf(still)).not.toContain("animateMotion");
    expect(svgOf(still)).not.toContain("transition");
    expect(find(still, (n) => n.attrs["data-flow"] === "channel")[0]?.children.length).toBe(3);
  });
});

describe("assembly stages, references and fallbacks", () => {
  it("lights the piece of the current stage, dims later ones and holds back their flows", () => {
    const staged: Props = {
      ...linkage,
      pieces: (linkage["pieces"] as Props[]).map((p, i) => ({ ...p, stage: i % 3 })),
      flows: [{ along: "channel", stage: 2 }],
      step: 1,
    };
    const root = render(staged);
    expect(piece(root, "moving")?.attrs["data-lit"]).toBe("true");
    expect(styleOf(piece(root, "tip"))).toContain("opacity:0.35");
    expect(find(root, (n) => n.attrs["data-flow"] === "channel")).toHaveLength(0);
    expect(
      find(root, (n) => n.attrs["stroke-dasharray"] !== undefined && n.tag === "rect"),
    ).toHaveLength(2);
  });

  it("refuses dangling references and joint cycles", () => {
    expect(() => render({ ...linkage, callouts: [{ target: "nope" }] })).toThrow(RenderError);
    const cyclic = {
      ...linkage,
      joints: [
        { id: "a", value: 1, parent: "b" },
        { id: "b", value: 1, parent: "a" },
      ],
      pieces: [
        {
          id: "p",
          label: "P",
          points: [
            [0, 0],
            [10, 0],
            [5, 9],
          ],
          joint: "a",
        },
      ],
      callouts: [],
      flows: [],
    };
    expect(() => render(cyclic)).toThrow(RenderError);
    expect(() =>
      render({ ...linkage, pieces: [{ id: "x", label: "X", shape: "band", from: [0, 0] }] }),
    ).toThrow(RenderError);
  });

  it("degrades to a numbered table of parts in callout order", () => {
    const table = tableFallback(linkage, ctxFor({ angle: 0 }));
    expect(table["type"]).toBe("table");
    expect((table["rows"] as Props[]).map((r) => r["part"])).toEqual([
      "Fixed segment",
      "Moving segment",
      "Strap",
      "Channel",
      "End piece",
    ]);
  });

  it("describes itself", () => {
    expect(assembly.describe(linkage, {}, ctxFor({ angle: 0 }))).toContain("6");
  });
});

describe("assembly visibility and band tone", () => {
  const pieceIds = (node: VNode): string[] =>
    find(node, (n) => n.attrs["data-piece"] !== undefined).map((n) =>
      String(n.attrs["data-piece"]),
    );
  const withPieces = (change: (p: Props) => Props, extra: Props = {}): Props => ({
    ...linkage,
    ...extra,
    pieces: (linkage["pieces"] as Props[]).map(change),
  });

  it("hides a piece whose visible is false, with its callout and flow", () => {
    const node = render(
      withPieces((p) => (p["id"] === "channel" ? { ...p, visible: "$angle > 30" } : p)),
    );
    expect(pieceIds(node)).not.toContain("channel");
    expect(svgOf(node)).not.toContain("-flow-0");
    const shownNow = render(
      withPieces((p) => (p["id"] === "channel" ? { ...p, visible: "$angle > 30" } : p)),
      {
        angle: 40,
      },
    );
    expect(pieceIds(shownNow)).toContain("channel");
  });

  it("toggles ghost pieces with showGhost", () => {
    expect(
      pieceIds(render({ ...linkage, showGhost: "$ghost" }, { angle: 0, ghost: 0 })),
    ).not.toContain("rest");
    expect(pieceIds(render({ ...linkage, showGhost: "$ghost" }, { angle: 0, ghost: 1 }))).toContain(
      "rest",
    );
    expect(pieceIds(render(linkage))).toContain("rest");
  });

  it("paints a taut band in its tautTone", () => {
    const strap = (tone?: string): string =>
      svgOf(
        render(
          withPieces((p) =>
            p["id"] === "strap" ? { ...p, taut: true, ...(tone ? { tautTone: tone } : {}) } : p,
          ),
        ),
      );
    expect(strap()).toContain("#9e3a22");
    expect(strap("plain")).not.toContain("#9e3a22");
  });
});

describe("assembly in a scene", () => {
  beforeAll(loadAllRenderers);

  it("passes the display gate with a slider driving its joint", () => {
    const spec = {
      version: "2",
      model: {
        kind: "custom",
        params: { angle: { init: 20, range: [0, 90], step: 1 } },
        checks: [{ invariant: "angle >= 0" }],
      },
      primitives: [linkage],
      interaction: [
        { kind: "slider", id: "i-angle", label: "Bend", sets: "angle", range: [0, 90], step: 1 },
      ],
    };
    expect(displayProblems(spec)).toEqual([]);
  });
});
