import { randomUUID } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import { expect, it } from "vitest";
import { rateLimitBuckets } from "../../../schema/security/privacy";
import { describeWithDatabase, type TestDatabase } from "../../../testing/describe-with-database";
import type {
  RateLimitBucketState,
  RateLimitBucketStep,
} from "../../ports/rate-limit-bucket-repository";
import { createDrizzleRateLimitBucketRepository } from "./rate-limit-bucket-repository";

const takeOne = (current: RateLimitBucketState): RateLimitBucketStep<boolean> =>
  current.tokens >= 1
    ? { next: { tokens: current.tokens - 1, updatedAtMs: current.updatedAtMs }, result: true }
    : { next: current, result: false };

const freshKey = (): string => `test:${randomUUID()}`;

const storedRow = (database: TestDatabase, key: string) =>
  database.admin.db.select().from(rateLimitBuckets).where(eq(rateLimitBuckets.key, key));

describeWithDatabase("rate limit bucket repository (PostgreSQL)", (database) => {
  it("creates a missing key from the initial state, then stores the step's next state", async () => {
    const repo = createDrizzleRateLimitBucketRepository(database().app.db);
    const key = freshKey();
    expect(await repo.update(key, { tokens: 3, updatedAtMs: 1_000 }, takeOne)).toBe(true);
    expect(await storedRow(database(), key)).toEqual([{ key, tokens: 2, updatedAtMs: 1_000 }]);
  });

  it("stores the state even when the step denies, so the refill clock moves", async () => {
    const repo = createDrizzleRateLimitBucketRepository(database().app.db);
    const key = freshKey();
    const denyAt = (current: RateLimitBucketState): RateLimitBucketStep<boolean> => ({
      next: { tokens: 0.5, updatedAtMs: current.updatedAtMs + 250 },
      result: false,
    });
    expect(await repo.update(key, { tokens: 0, updatedAtMs: 100 }, denyAt)).toBe(false);
    expect(await storedRow(database(), key)).toEqual([{ key, tokens: 0.5, updatedAtMs: 350 }]);
  });

  it("lets exactly the capacity through when parallel takes race across two connections", async () => {
    const { app, admin } = database();
    const [viaApp, viaAdmin] = [
      createDrizzleRateLimitBucketRepository(app.db),
      createDrizzleRateLimitBucketRepository(admin.db),
    ];
    const repoFor = (index: number) => (index % 2 === 0 ? viaApp : viaAdmin);
    const key = freshKey();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        repoFor(index).update(key, { tokens: 5, updatedAtMs: 0 }, takeOne),
      ),
    );
    expect(results.filter((allowed) => allowed)).toHaveLength(5);
  });

  it("prunes buckets last updated before the cutoff and keeps the newer ones", async () => {
    const repo = createDrizzleRateLimitBucketRepository(database().app.db);
    const stale = freshKey();
    const recent = freshKey();
    const cutoff = 2_000;
    await repo.update(stale, { tokens: 1, updatedAtMs: 1_000 }, takeOne);
    await repo.update(recent, { tokens: 1, updatedAtMs: 5_000 }, takeOne);

    const staleBefore = await database()
      .admin.db.select({ key: rateLimitBuckets.key })
      .from(rateLimitBuckets)
      .where(lt(rateLimitBuckets.updatedAtMs, cutoff));
    expect(await repo.pruneUpdatedBefore(cutoff)).toBe(staleBefore.length);
    expect(await storedRow(database(), stale)).toEqual([]);
    expect(await storedRow(database(), recent)).toHaveLength(1);
  });
});

describeWithDatabase("rate limit bucket row lock (PostgreSQL)", (database) => {
  it("makes a second take wait while another transaction holds the bucket row lock", async () => {
    const { app, admin } = database();
    const repo = createDrizzleRateLimitBucketRepository(app.db);
    const key = freshKey();
    await repo.update(key, { tokens: 1, updatedAtMs: 0 }, takeOne);

    let releaseHolder: () => void = () => undefined;
    const released = new Promise<void>((resolve) => {
      releaseHolder = resolve;
    });
    let markLocked: () => void = () => undefined;
    const locked = new Promise<void>((resolve) => {
      markLocked = resolve;
    });
    const holder = admin.db.transaction(async (tx) => {
      await tx.select().from(rateLimitBuckets).where(eq(rateLimitBuckets.key, key)).for("update");
      markLocked();
      await released;
    });

    await locked;
    let settled = false;
    const contender = repo.update(key, { tokens: 1, updatedAtMs: 0 }, takeOne).then((allowed) => {
      settled = true;
      return allowed;
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(settled).toBe(false);

    releaseHolder();
    await holder;
    expect(await contender).toBe(false);
  });
});
