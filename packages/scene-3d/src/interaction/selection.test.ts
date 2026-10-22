import { expect, test } from "vitest";
import { EMPTY_SELECTION, cycle, reduceSelection, tabStep } from "./selection.js";

const IDS = ["a", "b", "c"];

test("cycle wraps around in both directions", () => {
  expect(cycle(IDS, "a", 1)).toBe("b");
  expect(cycle(IDS, "c", 1)).toBe("a");
  expect(cycle(IDS, "a", -1)).toBe("c");
  expect(cycle(IDS, "b", -1)).toBe("a");
});

test("cycle starts at the first id going forward and the last going back when nothing is focused", () => {
  expect(cycle(IDS, undefined, 1)).toBe("a");
  expect(cycle(IDS, undefined, -1)).toBe("c");
  expect(cycle(IDS, "gone", 1)).toBe("a");
  expect(cycle([], "a", 1)).toBeUndefined();
});

test("tabStep leaves the scene past either end", () => {
  expect(tabStep(IDS, undefined, 1)).toBe("a");
  expect(tabStep(IDS, undefined, -1)).toBe("c");
  expect(tabStep(IDS, "a", 1)).toBe("b");
  expect(tabStep(IDS, "c", 1)).toBeUndefined();
  expect(tabStep(IDS, "a", -1)).toBeUndefined();
  expect(tabStep([], undefined, 1)).toBeUndefined();
});

test("reduceSelection moves focus, selects the focused object and clears", () => {
  expect(reduceSelection(EMPTY_SELECTION, "next", IDS).focused).toBe("a");
  expect(reduceSelection(EMPTY_SELECTION, "previous", IDS).focused).toBe("c");
  const selected = reduceSelection({ focused: "b", selected: undefined }, "select", IDS);
  expect(selected).toEqual({ focused: "b", selected: "b" });
  expect(reduceSelection({ focused: undefined, selected: "a" }, "select", IDS).selected).toBe("a");
  expect(reduceSelection(selected, "clear", IDS)).toEqual(EMPTY_SELECTION);
});

test("reduceSelection tab actions release focus at the ends", () => {
  expect(reduceSelection(EMPTY_SELECTION, "tabNext", IDS).focused).toBe("a");
  expect(reduceSelection(EMPTY_SELECTION, "tabPrevious", IDS).focused).toBe("c");
  expect(
    reduceSelection({ focused: "c", selected: undefined }, "tabNext", IDS).focused,
  ).toBeUndefined();
});
