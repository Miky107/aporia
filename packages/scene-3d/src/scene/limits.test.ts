import { expect, test } from "vitest";
import { SCOPE, SPEC, boxes, walls } from "../test-fixtures.js";
import { SPACE3D_LIMITS, Space3dLimitError, checkSpace3dLimits } from "./limits.js";

test("the limits are the documented budget", () => {
  expect(SPACE3D_LIMITS).toEqual({ objects: 400, vertices: 50_000 });
});

test("a spec within budget reports its vertex total", () => {
  expect(checkSpace3dLimits(SPEC, SCOPE)).toBeGreaterThan(0);
});

test("the object limit is 400 objects, counting children", () => {
  expect(() => checkSpace3dLimits(boxes(400), {})).not.toThrow();
  expect(() => checkSpace3dLimits(boxes(401), {})).toThrow(Space3dLimitError);
});

test("the vertex budget is checked against the sum over all objects", () => {
  expect(() => checkSpace3dLimits(walls(3), {})).not.toThrow();
  let caught: unknown;
  try {
    checkSpace3dLimits(walls(4), {});
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(Space3dLimitError);
  expect(caught instanceof Space3dLimitError && caught.report.kind).toBe("vertices");
});
test("stops sampling later objects once an earlier object exhausts the vertex budget", () => {
  const inputs = walls(4);
  expect(() =>
    checkSpace3dLimits(
      {
        ...inputs,
        objects: [
          ...(inputs.objects ?? []),
          { id: "never", shape: "surface", z: "unknownParameter", resolution: 120 },
        ],
      },
      {},
    ),
  ).toThrow(Space3dLimitError);
});
