import { describe, expect, it } from "vitest";
import { createProject } from "../domain/project.js";
import { applyRecord, type RecordEntry } from "../domain/record.js";
import { assertPredicted } from "./figure-version.js";

const AT = "2026-01-01T00:00:00.000Z";
const base = createProject({ slug: "p", goal: "Derivatives", mode: "learn", locale: "en" }, AT);
const decline = (quote: string): RecordEntry => ({
  kind: "attempt",
  text: "declined",
  provenance: "person",
  status: "declined",
  figure: 1,
  quote,
});
const version = { figure: 1, version: 1, question: "what is f'(x)?" } as Parameters<
  typeof assertPredicted
>[1];

describe("reveal gate", () => {
  it("stays closed after one decline and opens after two: the worked example is the reveal", () => {
    const one = applyRecord(base, [decline("I do not know")], AT).project;
    expect(() => {
      assertPredicted(one, version);
    }).toThrow(/Record the person's prediction first/);
    const two = applyRecord(one, [decline("?")], AT).project;
    expect(() => {
      assertPredicted(two, version);
    }).not.toThrow();
  });
});
