// @vitest-environment jsdom
import {
  AxesHelper,
  BoxGeometry,
  GridHelper,
  Group,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";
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

test("the scene holds ambient and three-point lighting and the root, plus the grid and axes when asked", () => {
  const root = new Group();
  expect(createScene({}, root, LIGHT_THEME).children).toHaveLength(5);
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

test("automatic framing keeps the bounding sphere in a narrow viewport", () => {
  const root = new Group();
  root.add(new Mesh(new BoxGeometry(4, 2, 2), new MeshBasicMaterial()));
  const wide = createCamera({}, root, {}, 1.6);
  const narrow = createCamera({}, root, {}, 0.5);
  expect(narrow.camera.position.length()).toBeGreaterThan(wide.camera.position.length());
  const horizontalHalfAngle = Math.atan(Math.tan((narrow.camera.fov * Math.PI) / 360) * 0.5);
  const radius = Math.sqrt(24) / 2;
  expect(narrow.camera.position.length() * Math.sin(horizontalHalfAngle)).toBeGreaterThan(radius);
});

test("an explicit host color scheme wins over the operating system", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const host = document.createElement("div");
  host.style.colorScheme = "light";
  expect(readTheme(host).dark).toBe(false);
});

test("fits long geometry to the viewport with useful occupancy", () => {
  const root = new Group();
  root.add(new Mesh(new BoxGeometry(8, 0.4, 1), new MeshBasicMaterial()));
  for (const aspect of [0.5, 1.6]) {
    const { camera } = createCamera({}, root, {}, aspect);
    camera.updateMatrixWorld();
    const points = [-4, 4].flatMap((x) =>
      [-0.2, 0.2].flatMap((y) => [-0.5, 0.5].map((z) => new Vector3(x, y, z).project(camera))),
    );
    expect(points.every((p) => Math.abs(p.x) < 1 && Math.abs(p.y) < 1)).toBe(true);
    expect(Math.max(...points.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))))).toBeGreaterThan(
      0.7,
    );
  }
});
