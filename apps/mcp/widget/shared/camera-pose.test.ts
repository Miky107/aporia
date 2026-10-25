import { expect, it } from "vitest";
import { readCameraPose } from "./camera-pose.js";
it("retains complete and legacy camera poses without inventing orientation", () => {
  const legacy = { position: [0, 0, 10], target: [0, 0, 0] };
  expect(readCameraPose(legacy)).toEqual(legacy);
  expect(readCameraPose({ ...legacy, position: [0, 0, 0] })).toBeUndefined();
  const full = { ...legacy, quaternion: [0, 0, 1, 0], distance: 10 };
  expect(readCameraPose(full)).toEqual(full);
  expect(readCameraPose({ ...full, quaternion: [0, 0, 0, 0] })).toBeUndefined();
  expect(readCameraPose({ ...full, distance: 0 })).toBeUndefined();
  expect(readCameraPose({ ...full, quaternion: [Infinity, 0, 0, 1] })).toBeUndefined();
});

it("canonicalizes finite scaled rotations before Three.js consumes saved state", () => {
  const camera = { position: [0, 0, 7], target: [0, 0, 0] };
  for (const factor of [1e-300, 1e200, 1e308]) {
    const pose = readCameraPose({ ...camera, quaternion: [factor, 0, 0, factor] });
    expect(pose?.quaternion?.[0]).toBeCloseTo(Math.SQRT1_2);
    expect(Math.hypot(...(pose?.quaternion ?? []))).toBeCloseTo(1);
  }
});
