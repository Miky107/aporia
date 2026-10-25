import { expect, it } from "vitest";
import { PerspectiveCamera, Quaternion, Vector3 } from "three";
import { orientationEndpoints } from "./camera-orientation.js";
it("derives implicit camera orientation with the same look-at basis as the renderer", () => {
  for (const position of [
    [4, 3, 5],
    [-4, 3, -5],
    [0, 10, 0],
    [0, -10, 0],
    [0, 0, -10],
  ]) {
    const camera = new PerspectiveCamera();
    camera.position.fromArray(position);
    camera.lookAt(new Vector3());
    const id = "_camera.view",
      plain = { [id]: { position, target: [0, 0, 0] } },
      explicit = { [id]: { ...plain[id], quaternion: [0, 0, 0, 1] } };
    const endpoints = orientationEndpoints(plain, explicit);
    const actual = new Quaternion(
      ...(endpoints.current[id]?.["quaternion"] as [number, number, number, number]),
    );
    expect(actual.angleTo(camera.quaternion)).toBeLessThan(1e-7);
    const returning = orientationEndpoints(explicit, plain);
    expect(
      new Quaternion(
        ...(returning.final[id]?.["quaternion"] as [number, number, number, number]),
      ).angleTo(camera.quaternion),
    ).toBeLessThan(1e-7);
  }
});
