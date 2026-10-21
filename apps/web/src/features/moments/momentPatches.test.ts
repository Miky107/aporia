import { describe, expect, it } from "vitest";

import { SCENE_SPEC } from "../../test/fixtures";
import { INITIAL_CURSOR, receivePatch } from "./momentPatches";

const retype = (type: string) => [{ op: "replace", path: "/primitives/0/type", value: type }];

describe("receivePatch", () => {
  it("applies patches in order and advances the cursor", () => {
    const first = receivePatch(SCENE_SPEC, INITIAL_CURSOR, { patchSeq: 0, ops: retype("grid") });
    expect(first.spec.primitives[0]?.type).toBe("grid");
    expect(first.cursor.applied).toBe(0);
  });

  it("buffers a gap and drains it when the missing patch arrives", () => {
    const late = receivePatch(SCENE_SPEC, INITIAL_CURSOR, { patchSeq: 1, ops: retype("curve") });
    expect(late.spec).toBe(SCENE_SPEC);
    expect(late.cursor.applied).toBe(-1);

    const filled = receivePatch(late.spec, late.cursor, { patchSeq: 0, ops: retype("grid") });
    expect(filled.spec.primitives[0]?.type).toBe("curve");
    expect(filled.cursor).toEqual({ applied: 1, buffered: {} });
  });

  it("drops duplicates and stale patches", () => {
    const first = receivePatch(SCENE_SPEC, INITIAL_CURSOR, { patchSeq: 0, ops: retype("grid") });
    const again = receivePatch(first.spec, first.cursor, { patchSeq: 0, ops: retype("curve") });
    expect(again).toEqual(first);
  });

  it("skips an invalid patch, keeps the last valid spec and does not block the next one", () => {
    const bad = receivePatch(SCENE_SPEC, INITIAL_CURSOR, {
      patchSeq: 0,
      ops: [{ op: "remove", path: "/nope" }],
    });
    expect(bad.spec).toBe(SCENE_SPEC);
    expect(bad.cursor.applied).toBe(0);
    expect(
      receivePatch(bad.spec, bad.cursor, { patchSeq: 1, ops: retype("grid") }).spec.primitives[0]
        ?.type,
    ).toBe("grid");
  });

  it("applies what is still buffered, in seq order, once the final patch arrives", () => {
    const one = receivePatch(SCENE_SPEC, INITIAL_CURSOR, { patchSeq: 1, ops: retype("grid") });
    const last = receivePatch(one.spec, one.cursor, {
      patchSeq: 2,
      ops: retype("curve"),
      final: true,
    });
    expect(last.spec.primitives[0]?.type).toBe("curve");
    expect(last.cursor).toEqual({ applied: 2, buffered: {} });
  });
});
