// Test identities. Each learner is a real account created through the auth service on the composed root: the recording
// email sender supplies the verification link, and the learner's personal access token is minted the way a user would.
import type { AuthApi } from "../application/auth/auth-api.js";
import type { RecordingEmailSender } from "../infrastructure/email/recording-sender.js";

/** Domain-level learner id for unit tests that never go through HTTP. */
export const TEST_USER_ID = "learner-1";
/** The learner that requests use when no `as` is given. */
export const OWNER_LEARNER = TEST_USER_ID;
export const TEST_PASSWORD = "correct-horse-battery-staple";

export interface TestHarness {
  readonly auth: AuthApi;
  readonly email: RecordingEmailSender;
}

const harnesses = new WeakMap<object, TestHarness>();
const tokensByApp = new WeakMap<object, Map<string, Promise<string>>>();

/** Associates a composed app with its auth service and mailbox, so requests can find a learner's token. */
export function registerHarness(app: object, harness: TestHarness): void {
  harnesses.set(app, harness);
}

async function seedLearner(harness: TestHarness, learner: string): Promise<string> {
  const email = `${learner}@example.test`;
  await harness.auth.signup({ email, password: TEST_PASSWORD });
  const link = harness.email.lastTo(email)?.text ?? "";
  const token = /token=([\w-]+)/u.exec(link)?.[1];
  if (token === undefined) throw new Error(`no verification link was sent to ${email}`);
  await harness.auth.verifyEmail(token);
  const login = await harness.auth.login({
    email,
    password: TEST_PASSWORD,
    ip: undefined,
    userAgent: undefined,
  });
  if (login.kind !== "ok") throw new Error(`seeded login for ${email} returned ${login.kind}`);
  const principal = await harness.auth.resolvePrincipal(login.sessionToken);
  if (principal === undefined) throw new Error(`seeded session for ${email} did not resolve`);
  const created = await harness.auth.createToken(principal, {
    name: "test",
    scopes: ["read", "write"],
  });
  return created.token;
}

/**
 * Returns the personal access token of a named learner on this app, creating the account on first use. Accounts are
 * created once per app, so repeated requests as the same learner share one identity.
 */
export function tokenFor(app: object, learner: string = OWNER_LEARNER): Promise<string> {
  const harness = harnesses.get(app);
  if (harness === undefined) throw new Error("app was not created by createTestApp");
  let tokens = tokensByApp.get(app);
  if (tokens === undefined) {
    tokens = new Map();
    tokensByApp.set(app, tokens);
  }
  let token = tokens.get(learner);
  if (token === undefined) {
    token = seedLearner(harness, learner);
    tokens.set(learner, token);
  }
  return token;
}
