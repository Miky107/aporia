import { eq } from "drizzle-orm";
import {
  authOauthIdentities,
  authOneTimeTokens,
  authPasswordCredentials,
  authPersonalAccessTokens,
  authSessions,
  authUsers,
} from "../../../schema/auth";
import type { AporiaDriverDb } from "../../../client";
import { type AporiaTx, withUserScope } from "../../_shared/scope";
import type { AuthErasureReport } from "../../ports/erasure-repository";
import { rowCountOf } from "../../../driver/result";

// Children before the account row; the counts are the rows each DELETE actually removed. Runs inside the caller's
// transaction, which must already carry the account's user scope (app.user_id).
export async function eraseAuthRows(tx: AporiaTx, userId: string): Promise<AuthErasureReport> {
  const oneTimeTokens = await tx
    .delete(authOneTimeTokens)
    .where(eq(authOneTimeTokens.userId, userId));
  const personalTokens = await tx
    .delete(authPersonalAccessTokens)
    .where(eq(authPersonalAccessTokens.userId, userId));
  const sessions = await tx.delete(authSessions).where(eq(authSessions.userId, userId));
  const oauthIdentities = await tx
    .delete(authOauthIdentities)
    .where(eq(authOauthIdentities.userId, userId));
  const credentials = await tx
    .delete(authPasswordCredentials)
    .where(eq(authPasswordCredentials.userId, userId));
  const account = await tx.delete(authUsers).where(eq(authUsers.id, userId));
  return {
    sessions: rowCountOf(sessions),
    personalTokens: rowCountOf(personalTokens),
    oneTimeTokens: rowCountOf(oneTimeTokens),
    oauthIdentities: rowCountOf(oauthIdentities),
    credentials: rowCountOf(credentials),
    account: rowCountOf(account),
  };
}

// Erases every auth.* row of one account in its own user-scoped transaction.
export function eraseAuthAccountRows(
  db: AporiaDriverDb,
  userId: string,
): Promise<AuthErasureReport> {
  return withUserScope(db, userId, (tx) => eraseAuthRows(tx, userId));
}
