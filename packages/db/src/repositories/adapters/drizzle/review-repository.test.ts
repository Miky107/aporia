import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { describeWithDatabase } from "../../../testing/describe-with-database";
import { expectDbError } from "../../../testing/expect-db-error";
import {
  newTestUlid,
  recordEvent,
  seedLearner,
  startSession,
  startThread,
} from "../../../testing/fixtures";
import { EntityNotFoundError } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import type { Moment, Thread } from "../../ports/contract-types";
import type { Repositories } from "../../ports/repositories";
import type { NewReviewAnswer, NewReviewItem, ReviewItem } from "../../ports/review-repository";

interface SeededMoment {
  readonly thread: Thread;
  readonly moment: Moment;
}

function day(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

async function seedMoment(repos: Repositories, learnerId: string): Promise<SeededMoment> {
  const thread = await startThread(repos, learnerId);
  const session = await startSession(repos, learnerId, thread.id);
  const turnId = await recordEvent(repos, learnerId, session.id);
  const moment = await repos.moments.append(learnerId, {
    threadId: thread.id,
    sessionId: session.id,
    parentMomentId: null,
    turnId,
    title: "Curva",
    spec: { kind: "plot" },
    userParams: { amplitude: 2 },
    thumbRef: null,
  });
  return { thread, moment };
}

function itemFor(
  seeded: SeededMoment,
  conceptId: string | null,
  dueAt: Date = day("2026-01-01"),
): NewReviewItem {
  return {
    threadId: seeded.thread.id,
    momentId: seeded.moment.id,
    conceptId,
    conceptLabel: `Concepto ${conceptId ?? "sin clave"}`,
    dueAt,
    fsrsState: { stability: 1 },
  };
}

// One item per moment: each item the tests need gets its own moment.
async function createOnOwnMoment(
  repos: Repositories,
  learnerId: string,
  conceptId: string | null,
  dueAt: Date = day("2026-01-01"),
): Promise<ReviewItem> {
  return repos.review.createItem(
    learnerId,
    itemFor(await seedMoment(repos, learnerId), conceptId, dueAt),
  );
}

function answerFor(itemId: string): NewReviewAnswer {
  return {
    id: newTestUlid(),
    itemId,
    answer: "La pendiente en ese punto",
    outcome: "full",
    certainty: "high",
    grade: 4,
    answeredAt: new Date("2026-06-01T10:00:00Z"),
  };
}

describeWithDatabase("review items (PostgreSQL)", (database) => {
  it("createItem is idempotent per learner and moment", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const seeded = await seedMoment(repos, learnerId);
    const first = await repos.review.createItem(learnerId, itemFor(seeded, null));
    expect(first.conceptId).toBeNull();
    const again = await repos.review.createItem(learnerId, itemFor(seeded, "concept.slope"));
    expect(again.id).toBe(first.id);
    expect(again.conceptId).toBeNull();
    expect(await repos.review.listByThread(learnerId, seeded.thread.id)).toHaveLength(1);
  });

  it("createItem returns the stored item to a racing caller that carries another id", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const seeded = await seedMoment(repos, learnerId);
    const [a, b] = await Promise.all([
      repos.review.createItem(learnerId, { ...itemFor(seeded, "concept.slope"), id: randomUUID() }),
      repos.review.createItem(learnerId, { ...itemFor(seeded, "concept.slope"), id: randomUUID() }),
    ]);
    expect(a.id).toBe(b.id);
    expect(await repos.review.listByThread(learnerId, seeded.thread.id)).toHaveLength(1);
  });

  it("stores a concept key as given", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const seeded = await seedMoment(repos, learnerId);
    const item = await repos.review.createItem(learnerId, itemFor(seeded, "concept.slope"));
    expect(item.conceptId).toBe("concept.slope");
    expect(item.conceptLabel).toBe("Concepto concept.slope");
  });

  it("createItem refuses a moment that belongs to another thread", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const seeded = await seedMoment(repos, learnerId);
    const otherThread = await startThread(repos, learnerId, "Other");
    const mismatched = { thread: otherThread, moment: seeded.moment };
    await expect(
      repos.review.createItem(learnerId, itemFor(mismatched, "concept.slope")),
    ).rejects.toThrow(EntityNotFoundError);
  });
});

describeWithDatabase("review prompts (PostgreSQL)", (database) => {
  it("setPrompt sets the prompt and lang once, then returns the item unchanged", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const seeded = await seedMoment(repos, learnerId);
    const item = await repos.review.createItem(learnerId, itemFor(seeded, "concept.slope"));
    const prepared = await repos.review.setPrompt(
      learnerId,
      item.id,
      "Que es una pendiente?",
      "es",
    );
    expect(prepared.prompt).toBe("Que es una pendiente?");
    expect(prepared.lang).toBe("es");
    const repeated = await repos.review.setPrompt(learnerId, item.id, "Otra pregunta", "en");
    expect(repeated.prompt).toBe("Que es una pendiente?");
    expect(repeated.lang).toBe("es");
  });

  it("setPrompt fails for an item another learner owns", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    const seeded = await seedMoment(repos, owner);
    const item = await repos.review.createItem(owner, itemFor(seeded, "concept.slope"));
    await expect(repos.review.setPrompt(other, item.id, "Intruso", "en")).rejects.toThrow(
      EntityNotFoundError,
    );
  });
});

describeWithDatabase("review scheduling (PostgreSQL)", (database) => {
  it("nextDue, countDue and nextDueAt use only prepared items", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const now = day("2026-06-01");
    const late = await createOnOwnMoment(repos, learnerId, "c.late", day("2026-05-03"));
    const early = await createOnOwnMoment(repos, learnerId, "c.early", day("2026-05-02"));
    const unprepared = await createOnOwnMoment(repos, learnerId, "c.unprepared", day("2026-05-01"));
    const future = await createOnOwnMoment(repos, learnerId, "c.future", day("2027-01-01"));
    const soon = await createOnOwnMoment(repos, learnerId, "c.soon", day("2026-07-01"));
    for (const item of [late, early, future, soon]) {
      await repos.review.setPrompt(learnerId, item.id, `Pregunta ${item.conceptLabel}`, "es");
    }
    expect((await repos.review.nextDue(learnerId, now))?.id).toBe(early.id);
    expect(await repos.review.countDue(learnerId, now)).toBe(2);
    expect((await repos.review.nextDueAt(learnerId, now))?.toISOString()).toBe(
      soon.dueAt.toISOString(),
    );
    expect(unprepared.prompt).toBeNull();
  });

  it("listPage pages every item newest first", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    // Created in this order, so the newest is the last one.
    await createOnOwnMoment(repos, learnerId, "c.january", day("2026-01-01"));
    await createOnOwnMoment(repos, learnerId, "c.march", day("2026-03-01"));
    await createOnOwnMoment(repos, learnerId, "c.february", day("2026-02-01"));
    const first = await repos.review.listPage(learnerId, { limit: 2 });
    expect(first.items.map((item) => item.conceptId)).toEqual(["c.february", "c.march"]);
    expect(first.nextCursor).not.toBeNull();
    const second = await repos.review.listPage(learnerId, { limit: 2, cursor: first.nextCursor });
    expect(second.items.map((item) => item.conceptId)).toEqual(["c.january"]);
    expect(second.nextCursor).toBeNull();
  });
});

describeWithDatabase("review answers and erasure (PostgreSQL)", (database) => {
  it("appendAnswer stores once and reports a retry as already stored", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const seeded = await seedMoment(repos, learnerId);
    const item = await repos.review.createItem(learnerId, itemFor(seeded, "concept.slope"));
    const answer = answerFor(item.id);
    expect(await repos.review.appendAnswer(learnerId, answer)).toBe(true);
    expect(await repos.review.appendAnswer(learnerId, answer)).toBe(false);
  });

  it("appendAnswer fails for an item another learner owns", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    const seeded = await seedMoment(repos, owner);
    const item = await repos.review.createItem(owner, itemFor(seeded, "concept.slope"));
    await expect(repos.review.appendAnswer(other, answerFor(item.id))).rejects.toThrow(
      EntityNotFoundError,
    );
  });

  it("the app role cannot update or delete review answers", async () => {
    const { admin, app, repos } = database();
    const learnerId = await seedLearner(admin);
    const seeded = await seedMoment(repos, learnerId);
    const item = await repos.review.createItem(learnerId, itemFor(seeded, "concept.slope"));
    await repos.review.appendAnswer(learnerId, answerFor(item.id));
    const statements = [
      sql`UPDATE interaction.review_answers SET outcome = 'none'`,
      sql`DELETE FROM interaction.review_answers`,
    ];
    for (const statement of statements) {
      await expectDbError(
        withLearnerScope(app.db, learnerId, (tx) => tx.execute(statement)),
        /permission denied/,
      );
    }
  });

  it("erasure removes the learner's review answers and items", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const seeded = await seedMoment(repos, learnerId);
    const item = await repos.review.createItem(learnerId, itemFor(seeded, "concept.slope"));
    await repos.review.setPrompt(learnerId, item.id, "Que es una pendiente?", "es");
    await repos.review.appendAnswer(learnerId, answerFor(item.id));
    const report = await repos.erasure.eraseLearner(learnerId);
    expect(report.deleted["interaction.review_answers"]).toBe(1);
    expect(report.deleted["interaction.review_items"]).toBe(1);
    expect(await repos.review.getItem(learnerId, item.id)).toBeNull();
  });
});
