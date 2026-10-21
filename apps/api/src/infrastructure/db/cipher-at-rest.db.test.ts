import { randomUUID } from "node:crypto";
import { learners } from "@aporia/db";
import type { SessionEventDraft } from "@aporia/tutor";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Persistence } from "../../ports/persistence.js";
import { createTestFieldCipher } from "./testing/cipher.js";
import { createDbPersistence } from "./index.js";
import {
  isDockerAvailable,
  SKIP_REASON,
  startTestDatabase,
  type TestDatabase,
} from "./testing/postgres.js";

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 120_000;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};
const SECRET = "needle-7f3a-learner-private-sentence";

/** Inserts a learner for `userId` and returns the learner id, which the tests need to differ from the user id. */
async function insertLearner(database: TestDatabase, userId: string): Promise<string> {
  const [row] = await database.admin.db
    .insert(learners)
    .values({ userId })
    .returning({ id: learners.id });
  if (row === undefined) throw new Error("the learner insert returned no row");
  return row.id;
}

/** Builds the persistence adapter under test on the application role of `database`. */
function createTestPersistence(database: TestDatabase): Persistence {
  return createDbPersistence({
    driver: database.driver,
    clock: { now: () => new Date() },
    logger,
    newId: randomUUID,
    cipher: createTestFieldCipher(),
  });
}

async function storesEventPayloadsAsCiphertext(
  database: TestDatabase,
  persistence: Persistence,
): Promise<void> {
  const owner = randomUUID();
  await database.admin.db.insert(learners).values({ id: owner, userId: owner });
  const thread = await persistence.threads.create({
    ownerId: owner,
    goal: "Understand limits",
    lang: "en",
  });
  const session = await persistence.sessions.start(owner, thread.id);
  await persistence.events.append(session.id, {
    event: "interpretation.made",
    data: { title: SECRET },
  } as unknown as SessionEventDraft);

  const raw = await database.admin.sql.unsafe(
    "SELECT payload::text AS payload FROM interaction.events",
  );
  expect(raw.length).toBeGreaterThan(0);
  for (const row of raw) {
    expect(String(row["payload"])).not.toContain(SECRET);
    expect(String(row["payload"])).toContain("$enc");
  }
  const events = await persistence.events.after(session.id, -1, 10);
  expect(JSON.stringify(events)).toContain(SECRET);
}

async function erasesLearnerWithDifferentIdFromUser(
  database: TestDatabase,
  persistence: Persistence,
): Promise<void> {
  const userId = randomUUID();
  const otherUser = randomUUID();
  const mine = await insertLearner(database, userId);
  const other = await insertLearner(database, otherUser);
  expect(mine).not.toBe(userId);

  await database.admin.sql.unsafe(
    "INSERT INTO interaction.notebook_cursors (learner_id, last_event_id) VALUES ($1, 'a'), ($2, 'b')",
    [mine, other],
  );

  await persistence.eraseLearner(userId);
  const left = await database.admin.sql.unsafe(
    "SELECT learner_id FROM interaction.notebook_cursors WHERE learner_id IN ($1, $2)",
    [mine, other],
  );
  expect(left.map((row) => String(row["learner_id"]))).toEqual([other]);
}

describe.skipIf(!isDockerAvailable())(
  `sealed fields at rest [${isDockerAvailable() ? "PostgreSQL" : SKIP_REASON}]`,
  () => {
    let database: TestDatabase;
    let persistence: Persistence;

    beforeAll(async () => {
      database = await startTestDatabase();
      persistence = createTestPersistence(database);
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await database.stop();
    }, SETUP_TIMEOUT);

    it("stores event payloads as ciphertext and reads them back", { timeout: TEST_TIMEOUT }, () =>
      storesEventPayloadsAsCiphertext(database, persistence),
    );

    it(
      "erases the data of the learner of an account whose learner id differs from its user id",
      { timeout: TEST_TIMEOUT },
      () => erasesLearnerWithDifferentIdFromUser(database, persistence),
    );
  },
);
