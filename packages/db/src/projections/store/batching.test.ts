import { describe, expect, it } from "vitest";
import { chunked, INSERT_BATCH } from "./batching";

describe("chunked", () => {
  it("keeps every row, in order, in slices of at most the batch size", () => {
    const rows = Array.from({ length: 1201 }, (_, index) => index);
    const batches = chunked(rows);
    expect(batches.map((batch) => batch.length)).toEqual([INSERT_BATCH, INSERT_BATCH, 201]);
    expect(batches.flat()).toEqual(rows);
  });

  it("returns no batches for no rows", () => {
    expect(chunked([])).toEqual([]);
  });
});
