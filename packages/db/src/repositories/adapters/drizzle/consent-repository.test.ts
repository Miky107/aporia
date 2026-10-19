import { expect, it } from "vitest";
import { describeWithDatabase } from "../../../testing/describe-with-database";
import { seedLearner } from "../../../testing/fixtures";
import { EntityNotFoundError } from "../../_shared/rows";

describeWithDatabase("consent repository (PostgreSQL)", (database) => {
  it("grants a consent and lists it as active", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const consent = await repos.consents.grant(learnerId, { kind: "audio_retention_days", scope: { days: 7 } });
    expect(consent).toMatchObject({ kind: "audio_retention_days", scope: { days: 7 }, revokedAt: null });
    expect(await repos.consents.listActive(learnerId)).toEqual([consent]);
  });

  it("revokes by setting revoked_at, keeping the row", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const consent = await repos.consents.grant(learnerId, { kind: "data_for_evals", scope: null });
    const revoked = await repos.consents.revoke(learnerId, consent.id);
    expect(revoked.revokedAt).toBeInstanceOf(Date);
    expect(await repos.consents.listActive(learnerId)).toEqual([]);
  });

  it("fails when revoking twice or revoking another learner's consent", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    const consent = await repos.consents.grant(owner, { kind: "mcp_server", scope: null });
    await expect(repos.consents.revoke(other, consent.id)).rejects.toThrow(EntityNotFoundError);
    await repos.consents.revoke(owner, consent.id);
    await expect(repos.consents.revoke(owner, consent.id)).rejects.toThrow(/active consent/);
  });
});
