import { describe, expect, it } from "vitest";
import {
  afterAttempt,
  type ChallengeSpec,
  type ChallengeTrack,
  createChallengeTrack,
  helpLevelOf,
  kindFor,
  MAX_LEVEL,
  MIN_LEVEL,
  PREVIOUS_MAX,
  START_LEVEL,
} from "./challenge-track.js";

const NOW = new Date("2026-10-20T09:00:00.000Z");
const DAY_MS = 86_400_000;

function newTrack(): ChallengeTrack {
  return createChallengeTrack({
    id: "c1",
    ownerId: "o1",
    threadId: "t1",
    conceptKey: "concept:slope",
    conceptLabel: "slope",
    momentId: "m1",
    now: NOW,
  });
}

function prepared(track: ChallengeTrack, problem = "A new problem about a ramp."): ChallengeTrack {
  const spec: ChallengeSpec = {
    kind: kindFor(track),
    frame: "problem",
    level: track.level,
    support: track.support,
    problem,
    lookFor: ["uses rise over run"],
    answer: null,
    check: null,
    setting: "ramp",
    itemHash: `h-${problem}`,
  };
  return { ...track, current: spec, lang: "en" };
}

const at = (days: number): Date => new Date(NOW.getTime() + days * DAY_MS);

describe("createChallengeTrack", () => {
  it("starts unprepared at the solve stage, unscaffolded, due a day later", () => {
    const track = newTrack();
    expect(track.current).toBeNull();
    expect(track.stage).toBe("solve");
    expect(track.level).toBe(START_LEVEL);
    expect(track.support).toBe("independent");
    expect(track.dueAt.getTime()).toBe(NOW.getTime() + DAY_MS);
  });
});

describe("kindFor", () => {
  it("asks to solve first, then alternates transfer and find-the-flaw", () => {
    const track = newTrack();
    expect(kindFor(track)).toBe("solve");
    const transfer = { ...track, stage: "transfer" as const };
    expect(kindFor(transfer)).toBe("transfer");
    const record = { at: NOW.toISOString(), kind: "transfer" as const, outcome: "full" as const };
    const afterTransfer = {
      ...transfer,
      history: [
        {
          ...record,
          helpLevel: 0,
          verifier: "rubric" as const,
          level: 2,
          support: "independent" as const,
          itemHash: "h",
        },
      ],
    };
    expect(kindFor(afterTransfer)).toBe("justify");
  });
});

describe("afterAttempt", () => {
  it("raises the level and moves on to transfer after an unsupported success", () => {
    const next = afterAttempt(prepared(newTrack()), {
      outcome: "full",
      certainty: "high",
      verifier: "rubric",
      at: at(1),
    });
    expect(next.level).toBe(START_LEVEL + 1);
    expect(next.stage).toBe("transfer");
    expect(next.support).toBe("independent");
    expect(next.current).toBeNull();
    expect(next.history.at(-1)?.helpLevel).toBe(0);
    expect(next.dueAt.getTime()).toBeGreaterThan(at(1).getTime());
  });

  it("steps back one level and names the first step after a failure", () => {
    const next = afterAttempt(prepared(newTrack()), {
      outcome: "none",
      certainty: "high",
      verifier: "rubric",
      at: at(1),
    });
    expect(next.level).toBe(START_LEVEL - 1);
    expect(next.support).toBe("stepped");
    expect(next.stage).toBe("solve");
    expect(next.card.lapses + next.card.reps).toBeGreaterThan(0);
  });

  it("fades the step at the same level after a helped success, counted as helped", () => {
    const stepped = { ...newTrack(), support: "stepped" as const, level: 1 };
    const next = afterAttempt(prepared(stepped), {
      outcome: "full",
      certainty: "high",
      verifier: "engine",
      at: at(1),
    });
    expect(next.level).toBe(1);
    expect(next.support).toBe("independent");
    expect(next.stage).toBe("solve");
    expect(next.history.at(-1)?.helpLevel).toBe(1);
  });
});

describe("afterAttempt without a level change", () => {
  it("keeps the level after a partial attempt", () => {
    const next = afterAttempt(prepared(newTrack()), {
      outcome: "partial",
      certainty: "medium",
      verifier: "rubric",
      at: at(1),
    });
    expect(next.level).toBe(START_LEVEL);
    expect(next.stage).toBe("solve");
  });

  it("changes nothing on an unclear attempt", () => {
    const track = prepared(newTrack());
    expect(
      afterAttempt(track, { outcome: "unclear", certainty: "low", verifier: "rubric", at: at(1) }),
    ).toBe(track);
  });

  it("clamps the level and keeps only the last problems", () => {
    let track: ChallengeTrack = newTrack();
    for (let i = 0; i < 6; i += 1) {
      track = afterAttempt(prepared(track, `Problem number ${String(i)} in a new setting.`), {
        outcome: "full",
        certainty: "high",
        verifier: "rubric",
        at: at(i + 1),
      });
    }
    expect(track.level).toBe(MAX_LEVEL);
    expect(track.previous).toHaveLength(PREVIOUS_MAX);
    expect(track.previous.at(-1)).toContain("number 5");
    for (let i = 0; i < 6; i += 1) {
      track = afterAttempt(prepared(track), {
        outcome: "none",
        certainty: "high",
        verifier: "rubric",
        at: at(10 + i),
      });
    }
    expect(track.level).toBe(MIN_LEVEL);
  });
});

describe("helpLevelOf", () => {
  it("is zero only without a scaffold", () => {
    expect(helpLevelOf("independent")).toBe(0);
    expect(helpLevelOf("stepped")).toBe(1);
  });
});
