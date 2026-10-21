// Publishes the principal for the request. It never rejects by itself: each route decides whether an anonymous caller
// is acceptable (see http/access.ts). Bearer carries personal access tokens only; the cookie carries sessions only.
import type { Context, MiddlewareHandler } from "hono";
import type { AuthApi } from "../../application/auth/auth-api.js";
import { PERSONAL_TOKEN_PREFIX, SESSION_TOKEN_PREFIX } from "../../application/auth/tokens.js";
import type { Principal } from "../../ports/auth.js";
import { readCookie, SECURE_COOKIES, type CookiePolicy } from "../cookies.js";
import type { AppEnv } from "../env.js";

const BEARER_PATTERN = /^Bearer\s+(\S+)$/iu;

type PrincipalResolver = Pick<AuthApi, "resolvePrincipal">;

/** A bearer header, even a malformed one, decides alone; the cookie is consulted only when no header was sent. */
async function resolveRequestPrincipal(
  auth: PrincipalResolver,
  sessionCookieName: string,
  c: Context<AppEnv>,
): Promise<Principal | undefined> {
  const header = c.req.header("authorization");
  if (header !== undefined) {
    const raw = BEARER_PATTERN.exec(header)?.[1];
    return raw?.startsWith(PERSONAL_TOKEN_PREFIX) ? auth.resolvePrincipal(raw) : undefined;
  }
  const cookie = readCookie(c, sessionCookieName);
  return cookie?.startsWith(SESSION_TOKEN_PREFIX) ? auth.resolvePrincipal(cookie) : undefined;
}

export function principalMiddleware(
  auth: PrincipalResolver,
  cookies: CookiePolicy = SECURE_COOKIES,
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set("principal", await resolveRequestPrincipal(auth, cookies.sessionName, c));
    await next();
  };
}
