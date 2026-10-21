// Child process for the crash and two-process tests. It opens a PGlite data dir the way the desktop sidecar does, prints
// the id of every thread once its write has committed, and keeps writing until the parent kills it.
import { randomUUID } from "node:crypto";
import { openDatabase } from "../composition/database.js";
import { LOCAL_USER_ID } from "../application/auth/local-user.js";
import { silentLogger } from "../adapters/logging/silent-logger.js";
import { createDbPersistence } from "../infrastructure/db/index.js";
import { seedLocalUser } from "../infrastructure/db/local-user.js";
import { createTestFieldCipher } from "../infrastructure/db/testing/cipher.js";

/** A safety stop, so a parent that fails to kill this process does not leave it writing forever. */
const MAX_WRITES = 5000;

async function main(): Promise<void> {
  const dir = process.argv[2];
  if (dir === undefined) throw new Error("usage: pglite-writer.ts <data-dir>");
  const opened = await openDatabase({ APORIA_PERSISTENCE: "pglite", APORIA_DATA_DIR: dir });
  if (opened === undefined) throw new Error("openDatabase returned no database for pglite");
  await seedLocalUser(opened.driver.orm, new Date());
  const persistence = createDbPersistence({
    driver: opened.driver,
    cipher: createTestFieldCipher(),
    clock: { now: () => new Date() },
    logger: silentLogger,
    newId: randomUUID,
  });
  for (let n = 0; n < MAX_WRITES; n += 1) {
    const thread = await persistence.threads.create({
      ownerId: LOCAL_USER_ID,
      goal: `write ${String(n)}`,
      lang: "en",
    });
    process.stdout.write(`${thread.id}\n`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
