import { expect, it } from "vitest";
import { Euler, Quaternion } from "three";
import { StagePlayer, mergeFrames } from "./playback.js";
import { alignedOrientation } from "./orientation.js";
import { validatePose } from "./resolve/properties.js";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
const q = (r: readonly number[]) =>
  new Quaternion().setFromEuler(new Euler(...(r as [number, number, number])));
function orientation(frame: MotionFrame): Quaternion {
  const pose = frame["part"] ?? {};
  return pose["quaternion"]
    ? new Quaternion(...(pose["quaternion"] as [number, number, number, number])).normalize()
    : q((pose["rotation"] ?? [0, 0, 0]) as number[]);
}
it("keeps the displayed orientation when switching representations, interrupting and reopening", () => {
  const start = q([0.8, 0.3, -0.4]),
    end = q([-0.2, 0.5, 0.4]);
  const base = { part: { rotation: [0, 0, 0] } },
    states = {
      a: { part: { quaternion: start.toArray() } },
      b: { part: { rotation: [-0.2, 0.5, 0.4] } },
      c: { part: { quaternion: q([0.4, -0.6, 0.1]).toArray() } },
    };
  const player = new StagePlayer(
    { initial: "a", states },
    { now: () => 0, request: () => 1, cancel: () => {} },
    { base: () => base, apply: () => {} },
  );
  player.go("b", true);
  expect(orientation(player.snapshot()).angleTo(start)).toBeLessThan(1e-7);
  player.seek(0.999999);
  expect(orientation(player.snapshot()).angleTo(end)).toBeLessThan(1e-7);
  player.seek(1);
  expect(orientation(player.snapshot()).angleTo(end)).toBeLessThan(1e-7);
  player.go("a", true);
  player.seek(0.4);
  const interrupted = orientation(player.snapshot());
  player.go("c", true);
  expect(orientation(player.snapshot()).angleTo(interrupted)).toBeLessThan(1e-7);
  player.seek(1);
  const arrived = orientation(player.snapshot());
  player.go("c");
  expect(orientation(player.snapshot()).angleTo(arrived)).toBeLessThan(1e-7);
  player.dispose();
});
it("converts XYZ orientations at singularities and rejects simultaneous conflicting representations", () => {
  for (const angles of [
    [0.3, Math.PI / 2, 0.7],
    [0.3, -Math.PI / 2, 0.7],
    [2.4, -0.4, -2.2],
  ]) {
    const expected = q(angles),
      current = { part: { quaternion: expected.toArray() } };
    const aligned = alignedOrientation(current, { part: { rotation: [0, 0, 0] } });
    expect(orientation(aligned).angleTo(expected)).toBeLessThan(1e-7);
    expect(aligned["part"]?.["quaternion"]).toBeUndefined();
  }
  expect(
    mergeFrames({ part: { quaternion: [0, 0, 0, 1] } }, { part: { rotation: [1, 0, 0] } }),
  ).toEqual({ part: { rotation: [1, 0, 0] } });
  expect(() => {
    validatePose({ rotation: [0, 0, 0], quaternion: [0, 0, 0, 1] });
  }).toThrow("one orientation");
});

it("refuses conflicting orientation writers before scheduling any animation", () => {
  const player = new StagePlayer(
    {
      initial: "a",
      states: { a: {}, b: { part: { rotation: [1, 0, 0] } } },
      transitions: [
        {
          from: "a",
          to: "b",
          clips: {
            kind: "parallel",
            clips: [
              { kind: "tween", target: "part", property: "rotation", to: [1, 0, 0], duration: 100 },
              {
                kind: "tween",
                target: "part",
                property: "quaternion",
                from: [0, 0, 0, 1],
                to: q([1, 0, 0]).toArray(),
                duration: 100,
              },
            ],
          },
        },
      ],
    },
    { now: () => 0, request: () => 1, cancel: () => {} },
    { base: () => ({ part: { rotation: [0, 0, 0] } }), apply: () => {} },
  );
  expect(() => {
    player.go("b", true);
  }).toThrow("one orientation");
  expect(player.stateId()).toBe("a");
  player.dispose();
});
