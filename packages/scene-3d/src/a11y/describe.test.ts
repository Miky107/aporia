import { expect, test } from "vitest";
import { EMPTY_SELECTION } from "../interaction/selection.js";
import type { OwnNode } from "../scene/types.js";
import { translator } from "./i18n.js";
import { describeScene, nameOf } from "./describe.js";
import { MESSAGES } from "./messages.js";

const en = translator({ locale: "en" });

function node(id: string, over: Partial<OwnNode> = {}): OwnNode {
  return {
    id,
    path: `objects[0]`,
    shape: "box",
    label: undefined,
    pick: true,
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], pivot: [0, 0, 0] },
    look: { material: "bone", visible: true, opacity: 1 },
    geometry: { size: [1, 1, 1] },
    ...over,
  };
}

test("an object is named by its label, or by its id when it has none", () => {
  expect(nameOf(node("femur", { label: "Femur" }))).toBe("Femur");
  expect(nameOf(node("femur"))).toBe("femur");
});

test("the description lists the visible objects and skips hidden ones", () => {
  const text = describeScene(
    [
      node("femur", { label: "Femur" }),
      node("hidden", { look: { material: "bone", visible: false, opacity: 1 } }),
    ],
    EMPTY_SELECTION,
    en,
  );
  expect(text).toBe("3D scene with 1 object. Femur: box, bone.");
});

test("an empty scene says so", () => {
  expect(describeScene([], EMPTY_SELECTION, en)).toBe("3D scene with no objects.");
});

test("focus and selection are described after the objects", () => {
  const nodes = [node("femur", { label: "Femur" })];
  expect(describeScene(nodes, { focused: "femur", selected: "femur" }, en)).toBe(
    "3D scene with 1 object. Femur: box, bone. Focus: Femur. Selected: Femur.",
  );
});

test("host messages change the wording and the numbers follow the locale", () => {
  const host = translator({ locale: "de", messages: { "space.name": "Szene" } });
  const nodes = Array.from({ length: 1234 }, (_, i) => node(`o${String(i)}`));
  const text = describeScene(nodes, EMPTY_SELECTION, host);
  expect(text.startsWith("Szene")).toBe(true);
  expect(text).toContain("1.234");
});

test("the catalog covers every shape and material the spec allows", () => {
  const shapes = [
    "box",
    "sphere",
    "cylinder",
    "cone",
    "torus",
    "plane",
    "arrow",
    "line",
    "points",
    "tube",
    "extrude",
    "lathe",
    "surface",
    "parametric",
    "molecule",
    "label",
    "group",
  ];
  const materials = [
    "bone",
    "cartilage",
    "muscle",
    "ligament",
    "tissue",
    "fluid",
    "membrane",
    "metal",
    "steel",
    "plastic",
    "glass",
    "wood",
    "concrete",
    "rubber",
    "paper",
    "screen",
    "wire",
    "light",
    "accent",
    "tension",
    "muted",
    "ink",
    "ghost",
  ];
  shapes.forEach((s) => {
    expect(MESSAGES[`shape.${s}`]).toBeDefined();
  });
  materials.forEach((m) => {
    expect(MESSAGES[`material.${m}`]).toBeDefined();
  });
});
