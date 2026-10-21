import { authUsers, learners, withUserScope, type AporiaDriverDb } from "@aporia/db";
import { LOCAL_USER_EMAIL, LOCAL_USER_ID } from "../../application/auth/local-user.js";

/**
 * Creates the desktop profile's single account and learner on first boot (ADR-046). Later boots find the rows and
 * change nothing. Runs in the account's own scope, the same way createAccount provisions a learner.
 */
export async function seedLocalUser(db: AporiaDriverDb, now: Date): Promise<void> {
  await withUserScope(db, LOCAL_USER_ID, async (tx) => {
    await tx
      .insert(authUsers)
      .values({
        id: LOCAL_USER_ID,
        email: LOCAL_USER_EMAIL,
        displayName: "Local",
        verifiedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();
    await tx
      .insert(learners)
      .values({ id: LOCAL_USER_ID, userId: LOCAL_USER_ID })
      .onConflictDoNothing();
  });
}
