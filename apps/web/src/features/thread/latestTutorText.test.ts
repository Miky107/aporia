import { describe, expect, it } from "vitest";

import { latestFinishedTutor } from "./latestTutorText";
import type { LearnerItem, TutorItem } from "./threadTypes";

function tutor(id: string, text: string, done: boolean): TutorItem {
  return {
    kind: "tutor",
    id,
    turnId: id,
    text,
    figureIds: [],
    done,
    reason: done ? "done" : null,
    notes: [],
    memory: null,
  };
}

const LEARNER: LearnerItem = {
  kind: "learner",
  id: "learner-1",
  text: "hola",
  fromMomentId: null,
  role: "message",
};

describe("latestFinishedTutor", () => {
  it("returns null when there is no finished tutor text", () => {
    expect(latestFinishedTutor([])).toBeNull();
    expect(latestFinishedTutor([LEARNER, tutor("t-1", "Hola", false)])).toBeNull();
  });

  it("returns the newest finished turn, ignoring learner items and streaming turns", () => {
    const items = [tutor("t-1", "Primera.", true), LEARNER, tutor("t-2", "Segunda", false)];
    expect(latestFinishedTutor(items)?.id).toBe("t-1");
  });

  it("skips a finished turn with blank text", () => {
    const items = [tutor("t-1", "Útil.", true), tutor("t-2", "   ", true)];
    expect(latestFinishedTutor(items)?.id).toBe("t-1");
  });
});
