import { expect, it } from "vitest";
import { threads } from "../schema/interaction/threads";
import { describeWithDatabase } from "../testing/describe-with-database";
import { expectDbError } from "../testing/expect-db-error";
import { seedLearner, startThread } from "../testing/fixtures";
import { withLearnerScope } from "./_shared/scope";

describeWithDatabase("row-level security (PostgreSQL)", (database) => {
  it("runs the test connection as a role subject to RLS", async () => {
    const { app } = database();
    const rows = await app.sql<{ bypass: boolean }[]>`
      SELECT rolbypassrls AS bypass FROM pg_roles WHERE rolname = current_user`;
    expect(rows[0]?.bypass).toBe(false);
  });

  it("returns no rows when no learner scope is set", async () => {
    const { admin, app, repos } = database();
    const learnerId = await seedLearner(admin);
    await startThread(repos, learnerId);
    expect(await app.db.select().from(threads)).toEqual([]);
  });

  it("blocks inserting a row owned by a different learner (WITH CHECK)", async () => {
    const { admin, app } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    await expectDbError(
      withLearnerScope(app.db, owner, (tx) =>
        tx.insert(threads).values({ learnerId: other, title: "forged", mode: "learn" }),
      ),
      /row-level security/,
    );
  });
});
