// @vitest-environment jsdom
import { expect, test } from "vitest";
import { createOrbit } from "./orbit-controller.js";

/** Keys only: with `interactive: false` the controller never touches the element. */
const NO_ELEMENT = document.createElement("div");

function orbit(damping: boolean) {
  const changes = { count: 0 };
  const controller = createOrbit(NO_ELEMENT, {
    position: [4, 3, 5],
    target: [0, 0, 0],
    damping,
    interactive: false,
    onChange: () => {
      changes.count += 1;
    },
    onTap: () => undefined,
  });
  return { controller, changes };
}

test("without damping, rotate and zoom apply at once and report each change", () => {
  const { controller, changes } = orbit(false);
  const start = controller.state();
  controller.rotate(0.5, 0);
  expect(controller.state().theta).toBeCloseTo(start.theta + 0.5);
  controller.zoom(0.5);
  expect(controller.state().radius).toBeCloseTo(start.radius * 0.5);
  expect(changes.count).toBe(2);
  expect(controller.step()).toBe(false);
});

test("reset returns to the spec view", () => {
  const { controller } = orbit(false);
  const start = controller.state();
  controller.rotate(1, 0.2);
  controller.zoom(0.3);
  controller.reset();
  expect(controller.state()).toEqual(start);
});

test("aim moves the orbit centre at once without damping", () => {
  const { controller } = orbit(false);
  controller.aim([1, 1, 1]);
  expect(controller.state().target).toEqual([1, 1, 1]);
});

test("with damping, aim eases toward its goal over frames and then settles", () => {
  const { controller } = orbit(true);
  controller.aim([1, 0, 0]);
  expect(controller.state().target[0]).toBe(0);
  expect(controller.step()).toBe(true);
  expect(controller.state().target[0]).toBeGreaterThan(0);
  let frames = 0;
  while (controller.step() && frames < 500) frames += 1;
  expect(controller.state().target[0]).toBeCloseTo(1, 3);
  expect(frames).toBeLessThan(500);
});

test("reset cancels an aim in progress", () => {
  const { controller } = orbit(true);
  controller.aim([2, 2, 2]);
  controller.reset();
  expect(controller.step()).toBe(false);
  expect(controller.state().target).toEqual([0, 0, 0]);
});

test("dispose is safe when the orbit was never interactive", () => {
  const { controller } = orbit(true);
  expect(() => {
    controller.dispose();
  }).not.toThrow();
});

test("camera flights can be interrupted and reconstructed with a controlled clock", () => {
  let now = 0;
  const controller = createOrbit(NO_ELEMENT, {
    position: [4, 3, 5],
    target: [0, 0, 0],
    damping: true,
    interactive: false,
    now: () => now,
    onChange: () => undefined,
    onTap: () => undefined,
  });
  controller.move([10, 5, 8], [2, 0, 0], 1000);
  now = 500;
  controller.step();
  const midpoint = controller.state();
  expect(midpoint.target[0]).toBeCloseTo(1);
  controller.move([1, 2, 3], [0, 1, 0], 1000);
  expect(controller.state()).toEqual(midpoint);
  now = 1500;
  expect(controller.step()).toBe(false);
  expect(controller.state().target).toEqual([0, 1, 0]);
  controller.move([4, 3, 5], [0, 0, 0], 0);
  expect(controller.state().target).toEqual([0, 0, 0]);
  controller.dispose();
});

test("hidden time does not advance an interrupted camera flight", () => {
  let now = 0;
  const controller = createOrbit(NO_ELEMENT, {
    position: [4, 3, 5],
    target: [0, 0, 0],
    damping: true,
    interactive: false,
    now: () => now,
    onChange: () => undefined,
    onTap: () => undefined,
  });
  controller.move([8, 3, 5], [4, 0, 0], 1000);
  now = 250;
  controller.step();
  const before = controller.state();
  controller.pause();
  now = 5000;
  expect(controller.step()).toBe(false);
  expect(controller.state()).toEqual(before);
  controller.move([4, 3, 5], [2, 0, 0], 1000);
  now = 9000;
  controller.resume();
  controller.step();
  expect(controller.state()).toEqual(before);
  now = 10000;
  controller.step();
  expect(controller.state().target).toEqual([2, 0, 0]);
  controller.dispose();
});
