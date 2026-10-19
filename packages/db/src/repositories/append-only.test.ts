import { eq } from "drizzle-orm";
import { it } from "vitest";
import { events } from "../schema/interaction/events";
import { moments } from "../schema/interaction/moments";
import { describeWithDatabase } from "../testing/describe-with-database";
import { expectDbError } from "../testing/expect-db-error";
import { recordEvent, seedLearner, startSession, startThread } from "../testing/fixtures";
import { withLearnerScope } from "./_shared/scope";

describeWithDatabase("append-only tables (PostgreSQL)", (database) => {
  it("rejects UPDATE on events, even for the owning learner", async () => {
    const { admin, app, repos } = database();
    const learnerId = await seedLearner(admin);
    const session = await startSession(repos, learnerId, (await startThread(repos, learnerId)).id);
    const eventId = await recordEvent(repos, learnerId, session.id);
    await expectDbError(
      withLearnerScope(app.db, learnerId, (tx) =>
        tx.update(events).set({ type: "edited" }).where(eq(events.id, eventId)),
      ),
      /append-only/,
    );
  });

  it("rejects DELETE on events", async () => {
    const { admin, app, repos } = database();
    const learnerId = await seedLearner(admin);
    const session = await startSession(repos, learnerId, (await startThread(repos, learnerId)).id);
    const eventId = await recordEvent(repos, learnerId, session.id);
    await expectDbError(
      withLearnerScope(app.db, learnerId, (tx) => tx.delete(events).where(eq(events.id, eventId))),
      /append-only/,
    );
  });

  it("rejects UPDATE on moments, even for the superuser", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const session = await startSession(repos, learnerId, thread.id);
    const turn = await recordEvent(repos, learnerId, session.id);
    const created = await repos.moments.append(learnerId, {
      threadId: thread.id,
      sessionId: session.id,
      parentMomentId: null,
      turnId: turn,
      title: "Curva",
      spec: {},
      userParams: {},
      thumbRef: null,
      pinnedName: null,
    });
    await expectDbError(
      admin.db.update(moments).set({ title: "edited" }).where(eq(moments.id, created.id)),
      /append-only/,
    );
  });
});
