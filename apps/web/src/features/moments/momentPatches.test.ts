import { describe, expect, it } from "vitest";

import { SCENE_SPEC } from "../../test/fixtures";
import { INITIAL_CURSOR, receivePatch } from "./momentPatches";

const retype = (type: string) => [{ op: "replace", path: "/primitives/0/type", value: type }];

describe("receivePatch", () => {
  it("applies patches in order and advances the cursor", () => {
    const first = receivePatch(SCENE_SPEC, INITIAL_CURSOR, 0, retype("grid"));
    expect(first.spec.primitives[0]?.type).toBe("grid");
    expect(first.cursor.applied).toBe(0);
  });

  it("buffers a gap and drains it when the missing patch arrives", () => {
    const late = receivePatch(SCENE_SPEC, INITIAL_CURSOR, 1, retype("curve"));
    expect(late.spec).toBe(SCENE_SPEC);
    expect(late.cursor.applied).toBe(-1);

    const filled = receivePatch(late.spec, late.cursor, 0, retype("grid"));
    expect(filled.spec.primitives[0]?.type).toBe("curve");
    expect(filled.cursor).toEqual({ applied: 1, buffered: {} });
  });

  it("drops duplicates and stale patches", () => {
    const first = receivePatch(SCENE_SPEC, INITIAL_CURSOR, 0, retype("grid"));
    const again = receivePatch(first.spec, first.cursor, 0, retype("curve"));
    expect(again).toEqual(first);
  });

  it("skips an invalid patch, keeps the last valid spec and does not block the next one", () => {
    const bad = receivePatch(SCENE_SPEC, INITIAL_CURSOR, 0, [{ op: "remove", path: "/nope" }]);
    expect(bad.spec).toBe(SCENE_SPEC);
    expect(bad.cursor.applied).toBe(0);
    expect(receivePatch(bad.spec, bad.cursor, 1, retype("grid")).spec.primitives[0]?.type).toBe("grid");
  });
});
