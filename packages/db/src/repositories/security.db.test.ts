import { eq, sql } from "drizzle-orm";
import { expect, it } from "vitest";
import type { FieldCipher } from "../crypto/field-cipher";
import { events } from "../schema/interaction/events";
import { recordEvidence, recordOfType, seedCurriculum, startBoundSession } from "../testing/curriculum";
import { describeWithDatabase } from "../testing/describe-with-database";
import { expectDbError } from "../testing/expect-db-error";
import { seedLearner } from "../testing/fixtures";
import { createRepositories } from "./index";
import type { NewInvocation } from "./ports/ai-invocation-repository";

const invocation: NewInvocation = {
  sessionId: null, eventId: null, taskId: "t", promptId: "p", promptVersion: 1, templateHash: "h",
  provider: "x", modelId: "m", modelVersion: null, inputHash: "i", requestHash: "r", outputHash: null,
  inputTokens: 10, outputTokens: 5, cachedTokens: null, costMicroUsd: 120, latencyMs: 30, outcome: "ok", errorCode: null,
};

describeWithDatabase("row-level security on the R-10 layers (PostgreSQL)", (database) => {
  it("hides another learner's mastery, graph nodes and invocations", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    const { kns, contractId } = await seedCurriculum(admin, owner, 1, []);
    const { sessionId } = await startBoundSession(repos, owner, contractId);
    await recordEvidence(repos, owner, { sessionId, knId: kns[0] ?? "", kind: "solve" });
    await recordOfType(repos, owner, sessionId, { type: "moment.created", payload: { title: "m" } });
    await repos.invocations.record(owner, invocation);

    expect(await repos.mastery.get(owner, kns[0] ?? "")).not.toBeNull();
    expect(await repos.mastery.get(other, kns[0] ?? "")).toBeNull();
    expect((await repos.graph.listNodes(other, {})).items).toEqual([]);
    expect(await repos.invocations.listRecent(other, 10)).toEqual([]);
    expect(await repos.invocations.listRecent(owner, 10)).toHaveLength(1);
  });

  it("refuses writes to the shared closure from the application role", async () => {
    const { app } = database();
    await expectDbError(app.db.execute(sql`DELETE FROM knowledge.prereq_closure`), /permission denied/);
  });

  it("refuses to write another learner's graph rows", async () => {
    const { admin, app } = database();
    const owner = await seedLearner(admin);
    const intruder = await seedLearner(admin);
    await expectDbError(
      app.db.transaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.learner_id', ${intruder}, true)`);
        await tx.execute(sql`INSERT INTO ai.invocations (learner_id, task_id, prompt_id, prompt_version, template_hash, provider,
          model_id, input_hash, request_hash, outcome) VALUES (${owner}, 't', 'p', 1, 'h', 'x', 'm', 'i', 'r', 'ok')`);
      }),
      /row-level security/,
    );
  });
});

const sealingCipher: FieldCipher = {
  passthrough: false,
  encrypt: (_learner, plaintext) => Promise.resolve({ keyVersion: 1, ciphertext: Buffer.from(plaintext).toString("base64") }),
  decrypt: (_learner, field) => Promise.resolve(Buffer.from(field.ciphertext, "base64").toString()),
  shred: () => Promise.resolve(),
};

describeWithDatabase("sealing and erasure (PostgreSQL)", (database) => {
  it("stores sealed event payloads and reads them back through the cipher", async () => {
    const { admin, app, repos } = database();
    const learnerId = await seedLearner(admin);
    const sealed = createRepositories(app.db, { cipher: sealingCipher });
    const { sessionId } = await startBoundSession(repos, learnerId, null);
    const record = await recordOfType(sealed, learnerId, sessionId, { type: "turn.user", payload: { text: "secreto" } });
    const rows = await admin.db.select().from(events).where(eq(events.id, record?.id ?? ""));
    expect(JSON.stringify(rows[0]?.payload)).not.toContain("secreto");
    expect(rows[0]?.payload).toMatchObject({ $enc: 1, k: 1 });
    const listed = await sealed.events.listBySession(learnerId, sessionId);
    expect(listed[0]?.payload).toEqual({ text: "secreto" });
  });

  it("erases every derived row of the learner and leaves no learner_id behind", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const { kns, contractId } = await seedCurriculum(admin, learnerId, 1, []);
    const { sessionId } = await startBoundSession(repos, learnerId, contractId);
    await recordEvidence(repos, learnerId, { sessionId, knId: kns[0] ?? "", kind: "solve" });
    await recordOfType(repos, learnerId, sessionId, { type: "interpretation.made", payload: { title: "i", knId: kns[0] } });
    await repos.invocations.record(learnerId, invocation);

    const report = await repos.erasure.eraseLearner(learnerId);

    expect(report.shredded).toBe(true);
    expect(report.deleted["graph.mastery"]).toBe(1);
    const left = await admin.db.execute<{ n: number }>(sql`SELECT
      (SELECT count(*) FROM graph.mastery WHERE learner_id = ${learnerId})
      + (SELECT count(*) FROM graph.nodes WHERE learner_id = ${learnerId})
      + (SELECT count(*) FROM graph.edges WHERE learner_id = ${learnerId})
      + (SELECT count(*) FROM graph.frontier WHERE learner_id = ${learnerId})
      + (SELECT count(*) FROM graph.projection_cursor WHERE learner_id = ${learnerId})
      + (SELECT count(*) FROM learner.assessment_evidence WHERE learner_id = ${learnerId})
      + (SELECT count(*) FROM ai.invocations WHERE learner_id = ${learnerId}) AS n`);
    expect(Number(left[0]?.n)).toBe(0);
  });
});
