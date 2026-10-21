import { describe, expect, it } from "vitest";
import { specFromJson } from "./challenge-codec.js";

const base = {
  kind: "solve",
  frame: "problem",
  level: 2,
  support: "independent",
  problem: "p",
  lookFor: ["a", "b"],
  setting: "s",
  itemHash: "h",
};

describe("specFromJson", () => {
  it("reads a stored answer key of each kind", () => {
    const vector = { kind: "vector", values: [20, 22], tolerance: 0, criteria: [0] };
    expect(specFromJson(JSON.stringify({ ...base, answer: null, check: vector }))?.check).toEqual(
      vector,
    );
    const exact = { kind: "exact", accept: ["O(n)"], criteria: [1] };
    expect(specFromJson(JSON.stringify({ ...base, answer: null, check: exact }))?.check).toEqual(
      exact,
    );
    expect(specFromJson(JSON.stringify({ ...base, answer: null, check: null }))?.check).toBeNull();
  });

  it("gives a problem stored before the key existed the key its engine answer implies", () => {
    const old = { ...base, answer: { expr: "3*4", value: 12, unit: null } };
    expect(specFromJson(JSON.stringify(old))?.check).toEqual({
      kind: "numeric",
      values: [12],
      tolerance: 0,
      criteria: [],
    });
    expect(specFromJson(JSON.stringify({ ...base, answer: null }))?.check).toBeNull();
  });

  it("reads a key it cannot make sense of as no problem, so the track is prepared again", () => {
    expect(
      specFromJson(
        JSON.stringify({
          ...base,
          answer: null,
          check: { kind: "vector", values: ["x"], tolerance: 0, criteria: [0] },
        }),
      ),
    ).toBeNull();
    expect(
      specFromJson(
        JSON.stringify({
          ...base,
          answer: null,
          check: { kind: "numeric", values: [1], tolerance: 0, criteria: [-1] },
        }),
      ),
    ).toBeNull();
    expect(specFromJson(JSON.stringify({ ...base, answer: null, check: "nope" }))).toBeNull();
  });
});
