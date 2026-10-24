import { expect, it } from "vitest";
import { compositionNotice } from "./preview-review.js";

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
