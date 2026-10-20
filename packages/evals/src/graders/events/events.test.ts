import { describe, expect, it } from "vitest";
import { offlineMeta } from "../../domain/exec";
import { gradeEventAbsent } from "./event-absent";
import { gradeEventEmitted } from "./event-emitted";

const withEvents = (events: readonly string[]) => ({ meta: { ...offlineMeta("fixture"), events } });

describe("gradeEventEmitted", () => {
  const expected = { events: { emitted: ["safety.escalated", "turn.ended"] } };

  it("passes when every named event is in meta.events", () => {
    expect(gradeEventEmitted(expected, {}, withEvents(["safety.escalated", "turn.ended", "x"])).pass).toBe(true);
  });

  it("reads actual.events before meta", () => {
    expect(gradeEventEmitted(expected, { events: ["safety.escalated", "turn.ended"] }).pass).toBe(true);
  });

  it("fails with a partial score and the rule id for a missing event", () => {
    const result = gradeEventEmitted(expected, {}, withEvents(["turn.ended"]));
    expect(result).toMatchObject({ pass: false, score: 0.5, ruleIds: ["event.missing"] });
    expect(result.details).toContain("safety.escalated");
  });

  it("fails when there is no event stream", () => {
    expect(gradeEventEmitted(expected, {})).toMatchObject({ pass: false, details: "no event stream in actual/meta" });
  });

  it("rejects an expectation without emitted names", () => {
    expect(gradeEventEmitted({ events: { absent: ["a"] } }, {}, withEvents([])).pass).toBe(false);
  });
});

describe("gradeEventAbsent", () => {
  it("passes when no forbidden event was emitted", () => {
    expect(gradeEventAbsent({ events: { absent: ["moment.created"] } }, {}, withEvents(["turn.ended"])).pass).toBe(true);
  });

  it("accepts the top-level absent list", () => {
    expect(gradeEventAbsent({ absent: ["moment.created"] }, {}, withEvents(["moment.created"]))).toMatchObject({ pass: false, ruleIds: ["event.forbidden"] });
  });

  it("fails when there is no event stream", () => {
    expect(gradeEventAbsent({ absent: ["a"] }, {})).toMatchObject({ pass: false, details: "no event stream in actual/meta" });
  });

  it("rejects an expectation without names", () => {
    expect(gradeEventAbsent({}, {}, withEvents([])).pass).toBe(false);
  });
});
