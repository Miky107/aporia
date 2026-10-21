// Development account helper. Creates (or reuses) a verified local account on the configured database and prints one
// personal access token for it. Refuses production and memory persistence, where the account would not survive.
// Usage: APORIA_DEV_PASSWORD='...' pnpm --filter @aporia/api dev:user -- you@example.test
import { silentLogger } from "../adapters/logging/silent-logger.js";
import type { AuthApi } from "../application/auth/auth-api.js";
import { composeRoot } from "../composition/index.js";
import { loadConfig, type AppConfig } from "../config.js";
import {
  createRecordingEmailSender,
  type RecordingEmailSender,
} from "../infrastructure/email/recording-sender.js";

const DEV_SCOPES = ["read", "write"] as const;

function refusal(config: AppConfig): string | undefined {
  if (config.NODE_ENV === "production") return "dev:user does not run in production.";
  if (config.APORIA_PERSISTENCE !== "db")
    return "dev:user needs APORIA_PERSISTENCE=db; memory persistence loses the account on exit.";
  return undefined;
}

/** Verifies through the link the signup mail carries, the same path a learner takes. Nothing leaves the machine. */
async function verifyFromMailbox(
  auth: AuthApi,
  mailbox: RecordingEmailSender,
  email: string,
): Promise<void> {
  const token = /token=([\w-]+)/u.exec(mailbox.lastTo(email)?.text ?? "")?.[1];
  if (token !== undefined) await auth.verifyEmail(token);
}

/** Signs in, mints a read and write token for the account, then ends the session it used. */
async function mintToken(auth: AuthApi, email: string, password: string): Promise<string> {
  const login = await auth.login({ email, password, ip: undefined, userAgent: "dev-user" });
  if (login.kind !== "ok")
    throw new Error(`sign-in returned ${login.kind}; an existing account needs its own password`);
  const principal = await auth.resolvePrincipal(login.sessionToken);
  if (principal === undefined) throw new Error("the new session did not resolve");
  const created = await auth.createToken(principal, { name: "dev", scopes: DEV_SCOPES });
  await auth.logout(principal);
  return created.token;
}

async function provision(
  auth: AuthApi,
  mailbox: RecordingEmailSender,
  email: string,
  password: string,
): Promise<string> {
  const signup = await auth.signup({ email, password });
  if (signup.kind === "weak-password")
    throw new Error(`password rejected: ${signup.issues.join(", ")}`);
  await verifyFromMailbox(auth, mailbox, email);
  return mintToken(auth, email, password);
}

async function main(): Promise<number> {
  // pnpm forwards its own "--" separator to the script, so the address is the first argument that is not it.
  const email = process.argv.slice(2).find((arg) => arg !== "--");
  const password = process.env["APORIA_DEV_PASSWORD"];
  if (email === undefined || password === undefined) {
    console.error("usage: APORIA_DEV_PASSWORD='...' pnpm --filter @aporia/api dev:user -- <email>");
    return 2;
  }
  const config = loadConfig(process.env);
  const refused = refusal(config);
  if (refused !== undefined) {
    console.error(refused);
    return 1;
  }
  const mailbox = createRecordingEmailSender();
  const root = composeRoot(config, process.env, { logger: silentLogger, email: mailbox });
  try {
    const token = await provision(root.auth, mailbox, email, password);
    console.log(`Account ready: ${email}`);
    console.log(`Personal access token (read and write, shown once): ${token}`);
    console.log(`Try: curl -H "authorization: Bearer ${token}" ${config.apiBase}/v1/threads`);
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  } finally {
    await root.shutdown();
  }
}

void main().then((code) => {
  process.exitCode = code;
});
