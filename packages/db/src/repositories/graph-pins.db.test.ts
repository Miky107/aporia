import { sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { recordOfType, seedCurriculum, startBoundSession } from "../testing/curriculum";
import { describeWithDatabase } from "../testing/describe-with-database";
import { newTestUlid, seedLearner } from "../testing/fixtures";

describeWithDatabase("moment pins (PostgreSQL)", (database) => {
  it("projects pin and unpin events and keeps the full history", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { threadId, sessionId } = await startBoundSession(repos, learnerId, null);
    const turn = newTestUlid();
    await repos.events.append(learnerId, { id: turn, sessionId, type: "turn.user", payload: {}, causationId: null });
    const moment = await repos.moments.append(learnerId, {
      threadId, sessionId, parentMomentId: null, turnId: turn, title: "Curva",
      spec: { kind: "plot" }, userParams: {}, thumbRef: null,
    });
    const command = (): { eventId: string; sessionId: string; momentId: string } => ({ eventId: newTestUlid(), sessionId, momentId: moment.id });

    const pinned = await repos.pins.pin(learnerId, { ...command(), name: "Favorita" });
    expect(pinned).toMatchObject({ name: "Favorita", unpinnedAt: null });
    expect((await repos.pins.listOpenByThread(learnerId, threadId)).map((pin) => pin.name)).toEqual(["Favorita"]);
    await repos.pins.unpin(learnerId, command());
    expect(await repos.pins.listOpenByThread(learnerId, threadId)).toEqual([]);
    await repos.pins.pin(learnerId, { ...command(), name: "Otra vez" });

    const history = await repos.pins.history(learnerId, moment.id);
    expect(history.map((pin) => pin.name)).toEqual(["Favorita", "Otra vez"]);
    expect(history[0]?.unpinnedAt).not.toBeNull();
  });
});

describeWithDatabase("closure and graph reads (PostgreSQL)", (database) => {
  it("serves ancestors and descendants from the published closure", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { kns } = await seedCurriculum(admin, learnerId, 4, [[1, 0], [2, 1], [3, 2]]);
    const [a, b, c, d] = kns as [string, string, string, string];
    expect(await repos.closure.ancestors(d)).toEqual([
      { knId: c, depth: 1 },
      { knId: b, depth: 2 },
      { knId: a, depth: 3 },
    ]);
    expect((await repos.closure.descendants(a)).map((entry) => entry.knId)).toEqual([b, c, d]);
    expect(await repos.closure.currentVersion()).not.toBeNull();
  });

  it("bounds neighbour walks by limit and survives cycles", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { sessionId } = await startBoundSession(repos, learnerId, null);
    for (const title of ["x", "y"]) {
      await recordOfType(repos, learnerId, sessionId, { type: "moment.created", payload: { title } });
    }
    const [n0, n1] = (await repos.graph.listNodes(learnerId, {})).items.map((node) => node.id) as [string, string];
    const source = (await repos.events.listBySession(learnerId, sessionId))[0]?.id ?? "";
    await admin.db.execute(sql`INSERT INTO graph.edges (id, learner_id, kind, from_id, to_id, origin, source_event_id)
      VALUES (gen_random_uuid(), ${learnerId}, 'relates', ${n0}, ${n1}, 'test', ${source}),
             (gen_random_uuid(), ${learnerId}, 'relates', ${n1}, ${n0}, 'test', ${source})`);
    expect(await repos.graph.neighbors(learnerId, { nodeId: n0, depth: 3 })).toHaveLength(1);
    expect(await repos.graph.neighbors(learnerId, { nodeId: n0, depth: 1, limit: 1 })).toHaveLength(1);
  });
});

describeWithDatabase("keyset pagination and query plans (PostgreSQL)", (database) => {
  it("pages nodes without overlap or OFFSET", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { sessionId } = await startBoundSession(repos, learnerId, null);
    for (let i = 0; i < 5; i += 1) {
      await recordOfType(repos, learnerId, sessionId, { type: "moment.created", payload: { title: `m${String(i)}` } });
    }
    const pages = [await repos.graph.listNodes(learnerId, { limit: 2 })];
    while (pages.length < 3) {
      const next = pages[pages.length - 1]?.next;
      pages.push(await repos.graph.listNodes(learnerId, { limit: 2, ...(next ? { after: next } : {}) }));
    }
    const ids = pages.flatMap((page) => page.items.map((node) => node.id));
    expect(new Set(ids).size).toBe(5);
    expect(pages[2]?.next).toBeNull();
  });

  it("answers the review queue from an index", async () => {
    const { admin } = database();
    const plan = await admin.db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL enable_seqscan = off`);
      const rows = await tx.execute<{ "QUERY PLAN": string }>(sql`EXPLAIN SELECT * FROM graph.mastery
        WHERE learner_id = ${"00000000-0000-0000-0000-000000000000"} AND next_review_at <= now() ORDER BY next_review_at LIMIT 10`);
      return [...rows].map((row) => row["QUERY PLAN"]).join("\n");
    });
    expect(plan).toMatch(/Index/);
    expect(plan).not.toMatch(/Seq Scan/);
  });
});
