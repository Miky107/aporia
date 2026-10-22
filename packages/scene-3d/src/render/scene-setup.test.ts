// @vitest-environment jsdom
import { AxesHelper, BoxGeometry, GridHelper, Group, Mesh, MeshBasicMaterial } from "three";
import { afterEach, expect, test, vi } from "vitest";
import { LIGHT_THEME } from "../materials/resolve.js";
import { createCamera, createScene, readTheme } from "./scene-setup.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("the camera frames the scene when the spec gives no view", () => {
  const root = new Group();
  const cube = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  cube.position.set(2, 0, 0);
  root.add(cube);
  const { start, interactive } = createCamera({}, root, {}, 1);
  expect(start.target[0]).toBeCloseTo(2);
  expect(start.target[1]).toBeCloseTo(0);
  expect(interactive).toBe(true);
});

test("an empty scene is framed on the origin", () => {
  expect(createCamera({}, new Group(), {}, 1).start.target).toEqual([0, 0, 0]);
});

test("the spec's view, field of view and orbit switch win over the framed view", () => {
  const { camera, start, interactive } = createCamera(
    { camera: { position: [1, 2, 3], target: [0, 0, 1], fov: 30, orbit: false } },
    new Group(),
    {},
    2,
  );
  expect(start).toEqual({ position: [1, 2, 3], target: [0, 0, 1] });
  expect(camera.fov).toBe(30);
  expect(camera.aspect).toBe(2);
  expect(camera.position.toArray()).toEqual([1, 2, 3]);
  expect(interactive).toBe(false);
});

test("camera values are expressions under the scope", () => {
  const { camera } = createCamera({ camera: { fov: "$zoom * 10" } }, new Group(), { zoom: 4 }, 1);
  expect(camera.fov).toBe(40);
});

test("the scene holds two lights and the root, plus the grid and axes when asked", () => {
  const root = new Group();
  expect(createScene({}, root, LIGHT_THEME).children).toHaveLength(3);
  const full = createScene({ grid: true, axes: true }, root, LIGHT_THEME);
  expect(full.children.some((child) => child instanceof GridHelper)).toBe(true);
  expect(full.children.some((child) => child instanceof AxesHelper)).toBe(true);
});

test("readTheme takes the host's scene tokens and the colour scheme", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("dark") }));
  const host = document.createElement("div");
  host.style.setProperty("--scene-accent", "#abcdef");
  const theme = readTheme(host);
  expect(theme.dark).toBe(true);
  expect(theme.accent).toBe("#abcdef");
  expect(theme.ink).toBeUndefined();
});
