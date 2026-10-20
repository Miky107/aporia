import { describe, expect, it } from "vitest";

import { makeMoment } from "../../test/fixtures";
import {
  addMoment,
  findMoment,
  latestMoment,
  selectDisplayedMoment,
} from "./momentModel";

const FIRST = makeMoment("m-1", 1, "Palabras");
const SECOND = makeMoment("m-2", 2, "Otra");

describe("addMoment", () => {
  it("appends a new moment", () => {
    expect(addMoment([FIRST], SECOND)).toEqual([FIRST, SECOND]);
  });

  it("ignores a moment whose id is already present", () => {
    const moments = [FIRST];
    expect(addMoment(moments, FIRST)).toBe(moments);
  });
});

describe("findMoment and latestMoment", () => {
  it("finds a moment by id", () => {
    expect(findMoment([FIRST, SECOND], "m-2")).toBe(SECOND);
    expect(findMoment([FIRST], "missing")).toBeUndefined();
  });

  it("returns the last moment, or undefined when empty", () => {
    expect(latestMoment([FIRST, SECOND])).toBe(SECOND);
    expect(latestMoment([])).toBeUndefined();
  });
});

describe("selectDisplayedMoment", () => {
  it("shows the focused moment when it is known", () => {
    expect(selectDisplayedMoment([FIRST, SECOND], "m-1")).toBe(FIRST);
  });

  it("falls back to the latest moment when focus is null or unknown", () => {
    expect(selectDisplayedMoment([FIRST, SECOND], null)).toBe(SECOND);
    expect(selectDisplayedMoment([FIRST, SECOND], "gone")).toBe(SECOND);
  });

  it("returns undefined when there are no moments", () => {
    expect(selectDisplayedMoment([], null)).toBeUndefined();
  });
});
