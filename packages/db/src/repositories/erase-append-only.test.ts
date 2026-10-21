import { count, eq, sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { threads } from "../schema/interaction/threads";
import { events } from "../schema/interaction/events";
import { moments } from "../schema/interaction/moments";
import { describeWithDatabase } from "../testing/describe-with-database";
import { expectDbError } from "../testing/expect-db-error";
import { recordEvent, seedLearner, startSession, startThread } from "../testing/fixtures";
import { withLearnerScope } from "./_shared/scope";
import { executeRows } from "../driver/result";

// ADR-025: security.erase_learner_append_only is the only path that deletes append-only rows. These tests run it as
// aporia_app, the role the erasure job uses, and check the scope guard and the rows it leaves behind.
describeWithDatabase("security.erase_learner_append_only (PostgreSQL)", (database) => {
  it("erases the scoped learner's events and moments, clears thread pointers, and leaves other learners intact", async () => {
    const { admin, app, repos } = database();
    const learnerA = await seedLearner(admin);
    const learnerB = await seedLearner(admin);
    const threadA = await startThread(repos, learnerA);
    const threadB = await startThread(repos, learnerB);
    const sessionA = await startSession(repos, learnerA, threadA.id);
    const sessionB = await startSession(repos, learnerB, threadB.id);
    const turnA = await recordEvent(repos, learnerA, sessionA.id);
    const turnB = await recordEvent(repos, learnerB, sessionB.id);
    const momentA = await repos.moments.append(learnerA, {
      threadId: threadA.id,
      sessionId: sessionA.id,
      parentMomentId: null,
      turnId: turnA,
      title: "A",
      spec: {},
      userParams: {},
      thumbRef: null,
    });
    await repos.moments.append(learnerB, {
      threadId: threadB.id,
      sessionId: sessionB.id,
      parentMomentId: null,
      turnId: turnB,
      title: "B",
      spec: {},
      userParams: {},
      thumbRef: null,
    });

    // The erasure job removes every table that references events or moments before calling the function (the
    // projection cursor is one of them). This test stands in for that step with the one dependent the fixtures create.
    await admin.db.execute(sql`DELETE FROM graph.projection_cursor WHERE learner_id = ${learnerA}`);

    const removed = await withLearnerScope(app.db, learnerA, async (tx) => {
      const result = await executeRows(
        tx,
        sql`SELECT security.erase_learner_append_only(${learnerA}::uuid) AS removed`,
      );
      return Number(result[0]?.removed);
    });

    expect(removed).toBeGreaterThanOrEqual(2);
    expect(await countWhere(admin, events, events.learnerId, learnerA)).toBe(0);
    expect(await countWhere(admin, moments, moments.threadId, threadA.id)).toBe(0);
    expect(await countWhere(admin, events, events.learnerId, learnerB)).toBe(1);
    expect(await countWhere(admin, moments, moments.threadId, threadB.id)).toBe(1);
    const [afterA] = await admin.db.select().from(threads).where(eq(threads.id, threadA.id));
    expect(afterA?.lastMomentId).toBeNull();
    expect(momentA.id).toBeTruthy();
  });
});

describeWithDatabase("security.erase_learner_append_only scope guard (PostgreSQL)", (database) => {
  it("refuses to erase a learner other than the caller's scope", async () => {
    const { admin, app, repos } = database();
    const learnerA = await seedLearner(admin);
    const learnerB = await seedLearner(admin);
    const sessionB = await startSession(repos, learnerB, (await startThread(repos, learnerB)).id);
    await recordEvent(repos, learnerB, sessionB.id);

    await expectDbError(
      withLearnerScope(app.db, learnerA, (tx) =>
        tx.execute(sql`SELECT security.erase_learner_append_only(${learnerB}::uuid)`),
      ),
      /scope does not match/,
    );
    expect(await countWhere(admin, events, events.learnerId, learnerB)).toBe(1);
  });

  it("refuses to run without any learner scope", async () => {
    const { admin, app, repos } = database();
    const learner = await seedLearner(admin);
    const session = await startSession(repos, learner, (await startThread(repos, learner)).id);
    await recordEvent(repos, learner, session.id);

    await expectDbError(
      app.db.transaction((tx) =>
        tx.execute(sql`SELECT security.erase_learner_append_only(${learner}::uuid)`),
      ),
      /scope does not match/,
    );
    expect(await countWhere(admin, events, events.learnerId, learner)).toBe(1);
  });

  it("keeps the append-only guard for direct DELETE by aporia_app", async () => {
    const { admin, app, repos } = database();
    const learner = await seedLearner(admin);
    const session = await startSession(repos, learner, (await startThread(repos, learner)).id);
    const eventId = await recordEvent(repos, learner, session.id);

    await expectDbError(
      withLearnerScope(app.db, learner, (tx) => tx.delete(events).where(eq(events.id, eventId))),
      /append-only/,
    );
  });
});

type AdminDb = Parameters<typeof seedLearner>[0];

async function countWhere(
  admin: AdminDb,
  table: typeof events | typeof moments,
  column: typeof events.learnerId | typeof moments.threadId,
  value: string,
): Promise<number> {
  const [row] = await admin.db.select({ value: count() }).from(table).where(eq(column, value));
  return row?.value ?? 0;
}
