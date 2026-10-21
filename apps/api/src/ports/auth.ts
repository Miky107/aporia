import type { PersonalScope } from "./auth-store.js";

/** Identity published by the auth middleware once a session cookie or personal access token is verified. */
export interface Principal {
  /** auth.users.id. This is the RLS subject (`app.user_id`) for every query made on behalf of the request. */
  readonly userId: string;
  readonly tenantId: string;
  readonly credential: "session" | "personal-token";
  /** Session id or personal access token id. */
  readonly credentialId: string;
  /** Scopes of a personal access token. Browser sessions carry both read and write. */
  readonly scopes: readonly PersonalScope[];
}
