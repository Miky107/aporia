import { describe, expect, it } from "vitest";

import { nextIndex } from "./listKeys";

describe("nextIndex", () => {
  it("moves down and wraps from the last item to the first", () => {
    expect(nextIndex(0, 3, "ArrowDown")).toBe(1);
    expect(nextIndex(2, 3, "ArrowDown")).toBe(0);
  });

  it("moves up and wraps from the first item to the last", () => {
    expect(nextIndex(2, 3, "ArrowUp")).toBe(1);
    expect(nextIndex(0, 3, "ArrowUp")).toBe(2);
  });

  it("starts from the ends when nothing is focused yet", () => {
    expect(nextIndex(-1, 3, "ArrowDown")).toBe(0);
    expect(nextIndex(-1, 3, "ArrowUp")).toBe(2);
  });

  it("jumps to the first and last items with Home and End", () => {
    expect(nextIndex(1, 4, "Home")).toBe(0);
    expect(nextIndex(1, 4, "End")).toBe(3);
  });

  it("returns null for other keys and for an empty list", () => {
    expect(nextIndex(0, 3, "Enter")).toBeNull();
    expect(nextIndex(0, 0, "ArrowDown")).toBeNull();
  });

  it("moves with the left and right arrows in a horizontal list", () => {
    expect(nextIndex(0, 3, "ArrowRight", "horizontal")).toBe(1);
    expect(nextIndex(0, 3, "ArrowLeft", "horizontal")).toBe(2);
    expect(nextIndex(0, 3, "ArrowDown", "horizontal")).toBeNull();
  });
});
