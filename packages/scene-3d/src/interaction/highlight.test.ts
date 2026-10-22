import {
  BoxGeometry,
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshStandardMaterial,
} from "three";
import { expect, test } from "vitest";
import { EMPHASIS_INTENSITY, emphasisFor, setEmphasis } from "./highlight.js";
import { EMPTY_SELECTION } from "./selection.js";

function surface(base?: { color: string; intensity: number }): MeshStandardMaterial {
  const material = new MeshStandardMaterial();
  if (base) material.userData["baseEmissive"] = base;
  return material;
}

test("selection or highlight wins, and keyboard focus is a lighter hover", () => {
  expect(emphasisFor("a", { focused: undefined, selected: "a" }, new Set())).toBe("selected");
  expect(emphasisFor("a", EMPTY_SELECTION, new Set(["a"]))).toBe("selected");
  expect(emphasisFor("a", { focused: "a", selected: "a" }, new Set())).toBe("selected");
  expect(emphasisFor("a", { focused: "a", selected: undefined }, new Set())).toBe("hover");
  expect(emphasisFor("a", EMPTY_SELECTION, new Set())).toBe("none");
});

test("setEmphasis glows the surfaces in the accent colour and restores the base look", () => {
  const material = surface({ color: "#102030", intensity: 0.1 });
  const group = new Group();
  group.add(new Mesh(new BoxGeometry(), material));
  setEmphasis(group, "selected", "#ff0000");
  expect(material.emissive.getHexString()).toBe("ff0000");
  expect(material.emissiveIntensity).toBe(EMPHASIS_INTENSITY.selected);
  setEmphasis(group, "none", "#ff0000");
  expect(material.emissive.getHexString()).toBe("102030");
  expect(material.emissiveIntensity).toBe(0.1);
});

test("setEmphasis without a base look restores black, and handles arrays of materials", () => {
  const first = surface();
  const second = surface();
  const group = new Group();
  group.add(new Mesh(new BoxGeometry(), [first, second]));
  setEmphasis(group, "hover", "#00ff00");
  expect(first.emissive.getHexString()).toBe("00ff00");
  expect(second.emissiveIntensity).toBe(EMPHASIS_INTENSITY.hover);
  setEmphasis(group, "none", "#00ff00");
  expect(first.emissive.getHexString()).toBe("000000");
  expect(first.emissiveIntensity).toBe(0);
});

test("setEmphasis leaves lines alone", () => {
  const line = new Line(new BufferGeometry(), new LineBasicMaterial({ color: "#123456" }));
  setEmphasis(line, "selected", "#ff0000");
  expect(line.material).toBeInstanceOf(LineBasicMaterial);
});
