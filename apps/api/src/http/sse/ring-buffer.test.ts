import { describe, expect, it } from "vitest";
import { createRingBuffer } from "./ring-buffer.js";

describe("createRingBuffer", () => {
  it("keeps items in insertion order below capacity", () => {
    const buffer = createRingBuffer<number>(3);
    buffer.push(1);
    buffer.push(2);
    expect(buffer.toArray()).toEqual([1, 2]);
  });

  it("drops the oldest items once full", () => {
    const buffer = createRingBuffer<number>(2);
    [1, 2, 3, 4].forEach((item) => { buffer.push(item); });
    expect(buffer.toArray()).toEqual([3, 4]);
  });

  it("returns a snapshot that later pushes do not change", () => {
    const buffer = createRingBuffer<number>(2);
    buffer.push(1);
    const snapshot = buffer.toArray();
    buffer.push(2);
    expect(snapshot).toEqual([1]);
    expect(buffer.toArray()).toEqual([1, 2]);
  });

  it.each([0, -1, 1.5, Number.NaN])("rejects capacity %s", (capacity) => {
    expect(() => createRingBuffer<number>(capacity)).toThrow(RangeError);
  });
});
