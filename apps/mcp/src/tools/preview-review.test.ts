import { expect, it } from "vitest";
import { compositionNotice, SEGMENT_LIMIT, segmentingNotice } from "./preview-review.js";

it("flags text-only drafts without rejecting legitimate source inspection", () => {
  expect(compositionNotice({ primitives: [{ type: "code" }] })).toContain("source or dataset");
  expect(compositionNotice({ primitives: [{ type: "table" }, { type: "highlight" }] })).toContain(
    "visible marks",
  );
});

it("does not mistake mixed spatial figures or invalid input for text-only drafts", () => {
  expect(compositionNotice({ primitives: [{ type: "code" }, { type: "bar" }] })).toBeUndefined();
  expect(compositionNotice({ primitives: [] })).toBeUndefined();
  expect(compositionNotice(null)).toBeUndefined();
});

it("suggests checking draft crowding only above the threshold", () => {
  const view = (n: number) => ({ primitives: Array.from({ length: n }, () => ({ type: "bar" })) });
  expect(segmentingNotice(view(SEGMENT_LIMIT + 1))).toContain("Segmenting check");
  expect(segmentingNotice(view(SEGMENT_LIMIT))).toBeUndefined();
  expect(segmentingNotice(null)).toBeUndefined();
});
