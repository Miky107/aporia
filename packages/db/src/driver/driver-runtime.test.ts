// Runtime behaviour of the driver port on both drivers: notifications, the nested-handle guard, transaction scripts and
// write counts. The result-helper tests are pure. The PGlite deadlock test documents the hazard the guard prevents.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { describe, expect, it } from "vitest";
import { openPglite } from "../pglite/pglite-open";
import {
  type Access,
  describeDriver,
  pgliteTarget,
  postgresTarget,
  type RegisterGroup,
  rejectionText,
  runRows,
  sleep,
  waitFor,
} from "../testing/driver-harness";
import { rowCountOf, rowsOf } from "./result";

/** Returns a promise and the function that resolves it, so a transaction can be held open until the test says so. */
function gate(): { wait: Promise<void>; open: () => void } {
  let open: () => void = () => undefined;
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait, open };
}

const registerNotificationTests: RegisterGroup = (access: Access) => {
  describe("notifications", () => {
    it("delivers a payload to a listener on the same channel and stops after unlisten", async () => {
      const { harness } = access();
      const channel = `runtime_${randomUUID().replaceAll("-", "_")}`;
      const seen: string[] = [];
      const unlisten = await harness.app.notifications.listen(channel, (payload) => {
        seen.push(payload);
      });
      await harness.app.notifications.notify(channel, "hello");
      await waitFor(() => seen.length > 0);
      await unlisten();
      await harness.app.notifications.notify(channel, "after-unlisten");
      await sleep(100);
      expect(seen).toEqual(["hello"]);
    });
  });
};

const registerGuardTests: RegisterGroup = (access: Access) => {
  describe("nested-handle guard", () => {
    it("rejects a call on the outer handle made from inside its own transaction", async () => {
      const { harness } = access();
      const text = await rejectionText(
        harness.app.transaction(() => harness.app.orm.execute(sql`SELECT 1 AS one`)),
      );
      expect(text).toMatch(/NestedHandleError: .*outer database handle/);
    });

    it("rejects a transaction opened from inside its own transaction", async () => {
      const { harness } = access();
      const text = await rejectionText(
        harness.app.transaction(() => harness.app.transaction(() => Promise.resolve("never"))),
      );
      expect(text).toMatch(/NestedHandleError: /);
    });

    it("lets an unrelated caller queue behind an open transaction and then finish", async () => {
      const { harness } = access();
      const hold = gate();
      const held = harness.app.transaction(async (tx) => {
        await tx.execute(sql`SELECT 1`);
        await hold.wait;
        return "committed";
      });
      const unrelated = harness.app.orm.execute(sql`SELECT 2 AS two`);
      await sleep(50);
      hold.open();
      await expect(held).resolves.toBe("committed");
      expect(rowsOf(await unrelated).map((row) => row.two)).toEqual([2]);
    });
  });
};

const registerScriptTests: RegisterGroup = (access: Access) => {
  describe("transactionScript", () => {
    it("rolls back every statement when the script throws", async () => {
      const { harness } = access();
      const title = `rollback-${randomUUID()}`;
      await expect(
        harness.admin.transactionScript(async (run) => {
          await run.rows(
            `INSERT INTO project.projects (owner_id, mode, title) VALUES ($1, 'learn', $2)`,
            [randomUUID(), title],
          );
          throw new Error("stop");
        }),
      ).rejects.toThrow("stop");
      const left = await runRows<{ n: number }>(
        harness.admin,
        `SELECT count(*)::int AS n FROM project.projects WHERE title = $1`,
        [title],
      );
      expect(left[0]?.n).toBe(0);
    });
  });
};

const registerWriteCountTests: RegisterGroup = (access: Access) => {
  describe("write counts", () => {
    it("reports the rows an UPDATE touched and zero for a no-match UPDATE", async () => {
      const { harness } = access();
      const owner = randomUUID();
      const title = `count-${randomUUID()}`;
      await runRows(
        harness.admin,
        `INSERT INTO project.projects (owner_id, mode, title) VALUES ($1, 'learn', $2), ($1, 'learn', $2)`,
        [owner, title],
      );
      const updated = await harness.admin.orm.execute(
        sql`UPDATE project.projects SET title = ${`${title}-x`} WHERE owner_id = ${owner}`,
      );
      expect(rowCountOf(updated)).toBe(2);
      const none = await harness.admin.orm.execute(
        sql`UPDATE project.projects SET title = 'unused' WHERE owner_id = ${randomUUID()}`,
      );
      expect(rowCountOf(none)).toBe(0);
    });
  });
};

describeDriver(pgliteTarget, [
  registerNotificationTests,
  registerGuardTests,
  registerScriptTests,
  registerWriteCountTests,
]);
describeDriver(postgresTarget(), [
  registerNotificationTests,
  registerGuardTests,
  registerScriptTests,
  registerWriteCountTests,
]);

describe("result helpers", () => {
  it("reads rows from an array result and from a { rows } result", () => {
    expect(rowsOf([{ a: 1 }])).toEqual([{ a: 1 }]);
    expect(rowsOf({ rows: [{ a: 1 }] })).toEqual([{ a: 1 }]);
  });

  it("rejects a result with no rows", () => {
    expect(() => rowsOf(42)).toThrow(TypeError);
  });

  it("reads the write count from count or from affectedRows", () => {
    expect(rowCountOf({ count: 3 })).toBe(3);
    expect(rowCountOf({ affectedRows: 4 })).toBe(4);
  });

  it("rejects a result with no write count", () => {
    expect(() => rowCountOf({})).toThrow(TypeError);
  });
});

describe("PGlite single connection", () => {
  it("deadlocks when the transaction callback reaches back to the database handle", async () => {
    // The instance is left wedged on purpose. This test owns an in-memory database that no other test uses.
    const isolated = await openPglite();
    const orm = drizzle(isolated);
    const outcome = await Promise.race([
      orm.transaction(async () => (await orm.execute(sql`SELECT 1 AS one`)).rows.length),
      sleep(1_500).then(() => "timed out"),
    ]);
    expect(outcome).toBe("timed out");
  });
});
