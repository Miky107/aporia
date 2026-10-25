import {
  LineDashedMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PointsMaterial,
} from "three";
import { expect, test, vi } from "vitest";
import { LIGHT_THEME, resolveMaterial } from "../materials/resolve.js";
import { createKit, createSurfaceMaterial } from "./materials.js";

test("a standard look makes a standard material that remembers its base emissive", () => {
  const look = resolveMaterial("bone", LIGHT_THEME);
  const material = createSurfaceMaterial({ ...look, kind: "standard" });
  expect(material).toBeInstanceOf(MeshStandardMaterial);
  expect(material).not.toBeInstanceOf(MeshPhysicalMaterial);
  expect(material.userData["baseEmissive"]).toEqual({
    color: look.color,
    intensity: look.emissive,
  });
});

test("a physical look makes a physical material with its clearcoat", () => {
  const look = resolveMaterial("glass", LIGHT_THEME);
  const material = createSurfaceMaterial({ ...look, kind: "physical", clearcoat: 0.5 });
  expect(material).toBeInstanceOf(MeshPhysicalMaterial);
  expect(material).toMatchObject({ clearcoat: 0.5 });
});

test("a kit caches its surface and line materials and makes points on demand", () => {
  const kit = createKit("ghost", LIGHT_THEME, 1);
  expect(kit.look.ghost).toBe(true);
  expect(kit.surface()).toBe(kit.surface());
  expect(kit.line()).toBeInstanceOf(LineDashedMaterial);
  expect(kit.line()).toBe(kit.line());
  expect(kit.points(0.05)).toBeInstanceOf(PointsMaterial);
  expect(kit.points(0.05)).not.toBe(kit.points(0.05));
  kit.dispose();
});

test("atoms share one material per element", () => {
  const kit = createKit("plastic", LIGHT_THEME, 1);
  const oxygen = kit.atom("O");
  expect(kit.atom("O")).toBe(oxygen);
  expect(kit.atom("H")).not.toBe(oxygen);
  kit.dispose();
});

test("a kit's opacity makes its surface transparent", () => {
  const kit = createKit("glass", LIGHT_THEME, 0.5);
  expect(kit.look.transparent).toBe(true);
  expect(kit.surface()).toMatchObject({ transparent: true });
  kit.dispose();
});

test("disposing a kit frees every material it made", () => {
  const kit = createKit("bone", LIGHT_THEME, 1);
  const surface = kit.surface();
  const spy = vi.spyOn(surface, "dispose");
  kit.dispose();
  expect(spy).toHaveBeenCalledTimes(1);
});

test("keeps specialized surface properties when restyling fixed-color materials", () => {
  const kit = createKit("plastic", LIGHT_THEME, 1),
    atom = kit.atom("O");
  const emissive = atom.emissive.clone(),
    base = structuredClone(atom.userData["baseEmissive"] as { color: string; intensity: number });
  kit.restyle({ ...LIGHT_THEME, accent: "#ff0000" }, 0.5);
  expect(atom.emissive.equals(emissive)).toBe(true);
  expect(atom.userData["baseEmissive"]).toEqual(base);
  expect(atom.roughness).toBe(0.35);
  expect(atom.metalness).toBe(0);
  expect(atom.emissiveIntensity).toBe(0.02);
  expect(atom.opacity).toBe(0.5);
  kit.dispose();
});

test("visual colors affect retained surfaces, lines, points and future materials", () => {
  const kit = createKit("plastic", LIGHT_THEME, 1),
    surface = kit.surface();
  const original = surface.color.clone();
  kit.setOpacityFactor(0.4);
  expect(kit.setColor("#ff0000")).toBe(true);
  expect(kit.setColor("#ff0000")).toBe(false);
  expect(surface.color.getHexString()).toBe("ff0000");
  expect(kit.line().color.getHexString()).toBe("ff0000");
  expect(kit.points(0.1).opacity).toBe(0.4);
  expect(kit.atom("O").color.getHexString()).toBe("ff0000");
  kit.restyle({ ...LIGHT_THEME, accent: "#00ff00" }, 0.5);
  expect(kit.surface()).toBe(surface);
  expect(surface.color.getHexString()).toBe("ff0000");
  expect(surface.opacity).toBe(0.2);
  kit.setColor(undefined);
  expect(surface.color.equals(original)).toBe(true);
  expect(kit.atom("O").color.equals(original)).toBe(false);
  kit.dispose();
});

test("sprite glyph masks preserve transparency through restyles and opacity changes", () => {
  const kit = createKit("accent", LIGHT_THEME, 1),
    sprite = kit.sprite();
  expect(sprite).toMatchObject({ transparent: true, depthWrite: false, opacity: 1 });
  kit.setColor("#663399");
  kit.setOpacityFactor(0.3);
  expect(sprite.color.getHexString()).toBe("663399");
  expect(sprite.opacity).toBe(0.3);
  kit.restyle({ ...LIGHT_THEME, accent: "#00ff00" }, 1);
  kit.setColor(undefined);
  kit.setOpacityFactor(1);
  expect(sprite).toMatchObject({ transparent: true, depthWrite: false, opacity: 1 });
  expect(sprite.color.getHexString()).toBe("00ff00");
  kit.dispose();
});

test("color alpha multiplies material and motion alpha without breaking glyph masks", () => {
  const kit = createKit("accent", LIGHT_THEME, 0.5),
    surface = kit.surface(),
    sprite = kit.sprite();
  kit.setOpacityFactor(0.4);
  kit.setColor("#ff000080");
  expect(surface.color.getHexString()).toBe("ff0000");
  expect(surface.opacity).toBeCloseTo((0.2 * 128) / 255);
  expect(sprite.opacity).toBeCloseTo(surface.opacity);
  kit.setColor("rgb(0, 255, 0)");
  expect(surface.color.getHexString()).toBe("00ff00");
  expect(surface.opacity).toBeCloseTo(0.2);
  kit.dispose();
});
