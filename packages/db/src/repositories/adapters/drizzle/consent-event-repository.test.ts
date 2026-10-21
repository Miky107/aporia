import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { describeWithDatabase } from "../../../testing/describe-with-database";
import { consentEvents } from "../../../schema/security/privacy";
import { createDrizzleConsentEventRepository } from "./consent-event-repository";

describeWithDatabase("consent event repository (PostgreSQL)", (database) => {
  it("appends an event and returns it with the database timestamp", async () => {
    const { app } = database();
    const repo = createDrizzleConsentEventRepository(app.db);
    const stored = await repo.append(randomUUID(), {
      purpose: "trace_content",
      granted: true,
      policyVersion: 1,
    });
    expect(stored).toMatchObject({ purpose: "trace_content", granted: true, policyVersion: 1 });
    expect(stored.recordedAt).toBeInstanceOf(Date);
  });

  it("reports the latest event per purpose and omits purposes that were never answered", async () => {
    const { app } = database();
    const repo = createDrizzleConsentEventRepository(app.db);
    const userId = randomUUID();
    await repo.append(userId, { purpose: "trace_content", granted: true, policyVersion: 1 });
    await repo.append(userId, { purpose: "trace_content", granted: false, policyVersion: 1 });
    await repo.append(userId, { purpose: "product_email", granted: true, policyVersion: 1 });
    const latest = await repo.latestByPurpose(userId);
    expect(latest.map(({ purpose, granted }) => ({ purpose, granted }))).toEqual([
      { purpose: "product_email", granted: true },
      { purpose: "trace_content", granted: false },
    ]);
  });

  it("keeps every change as history and never shows one user's events to another", async () => {
    const { app, admin } = database();
    const repo = createDrizzleConsentEventRepository(app.db);
    const owner = randomUUID();
    await repo.append(owner, { purpose: "voice_audio_retention", granted: true, policyVersion: 1 });
    await repo.append(owner, {
      purpose: "voice_audio_retention",
      granted: false,
      policyVersion: 1,
    });
    const history = await admin.db
      .select()
      .from(consentEvents)
      .where(eq(consentEvents.userId, owner));
    expect(history).toHaveLength(2);
    expect(await repo.latestByPurpose(randomUUID())).toEqual([]);
  });
});
