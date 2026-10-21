import { sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { describeWithDatabase } from "../../../testing/describe-with-database";
import { seedLearner, startThread } from "../../../testing/fixtures";
import type { ChallengeTrackUpdate, NewChallengeTrack } from "../../ports/challenge-repository";
import type { Thread } from "../../ports/contract-types";

const DUE = new Date("2026-01-02T00:00:00Z");
const NOW = new Date("2026-01-05T00:00:00Z");

function trackFor(thread: Thread, conceptKey: string): NewChallengeTrack {
  return {
    threadId: thread.id,
    conceptKey,
    conceptLabel: `Concepto ${conceptKey}`,
    momentId: null,
    stage: "solve",
    level: 2,
    support: "independent",
    fsrsState: { stability: 0, reps: 0 },
    dueAt: DUE,
  };
}

function updateOf(overrides: Partial<ChallengeTrackUpdate>): ChallengeTrackUpdate {
  return {
    stage: "solve",
    level: 2,
    support: "independent",
    fsrsState: {},
    dueAt: DUE,
    spec: null,
    lang: null,
    previous: null,
    history: [],
    ...overrides,
  };
}

describeWithDatabase("challenge tracks (PostgreSQL)", (database) => {
  it("ensure is idempotent per learner and concept key", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const first = await repos.challenges.ensure(learnerId, trackFor(thread, "concept.slope"));
    const again = await repos.challenges.ensure(learnerId, {
      ...trackFor(thread, "concept.slope"),
      level: 4,
    });
    expect(again.id).toBe(first.id);
    expect(again.level).toBe(2);
    expect(await repos.challenges.list(learnerId)).toHaveLength(1);
  });

  it("counts only prepared tracks as due and seals the spec at rest", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const track = await repos.challenges.ensure(learnerId, trackFor(thread, "concept.area"));
    expect(await repos.challenges.countDue(learnerId, NOW)).toBe(0);
    expect(await repos.challenges.nextDue(learnerId, NOW)).toBeNull();
    const spec = JSON.stringify({ problem: "Un problema nuevo" });
    await repos.challenges.update(
      learnerId,
      track.id,
      updateOf({ fsrsState: track.fsrsState, spec, lang: "es" }),
    );
    expect(await repos.challenges.countDue(learnerId, NOW)).toBe(1);
    expect((await repos.challenges.nextDue(learnerId, NOW))?.spec).toBe(spec);
    const raw = await admin.db.execute<{ spec_sealed: string }>(
      sql`SELECT spec_sealed FROM interaction.challenges WHERE id = ${track.id}`,
    );
    expect(raw[0]?.spec_sealed).not.toContain("Un problema nuevo");
  });
});

describeWithDatabase("challenge attempt history (PostgreSQL)", (database) => {
  it("reads the latest attempt time from the history and hides tracks from other learners", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const other = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const track = await repos.challenges.ensure(learnerId, trackFor(thread, "concept.rate"));
    expect(await repos.challenges.lastAttemptAt(learnerId)).toBeNull();
    await repos.challenges.update(
      learnerId,
      track.id,
      updateOf({
        stage: "transfer",
        level: 3,
        fsrsState: track.fsrsState,
        dueAt: NOW,
        previous: JSON.stringify(["Un problema anterior"]),
        history: [{ at: "2026-01-03T10:00:00.000Z", outcome: "full" }],
      }),
    );
    expect(await repos.challenges.lastAttemptAt(learnerId)).toEqual(
      new Date("2026-01-03T10:00:00.000Z"),
    );
    expect((await repos.challenges.get(learnerId, track.id))?.previous).toContain("anterior");
    expect(await repos.challenges.get(other, track.id)).toBeNull();
    expect(await repos.challenges.list(other)).toHaveLength(0);
  });
});

describeWithDatabase("challenge track updates (PostgreSQL)", (database) => {
  it("rejects a spec without its language", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const track = await repos.challenges.ensure(learnerId, trackFor(thread, "concept.mean"));
    await expect(
      repos.challenges.update(
        learnerId,
        track.id,
        updateOf({ level: 1, support: "stepped", dueAt: NOW, spec: "{}" }),
      ),
    ).rejects.toThrow(RangeError);
  });
});
