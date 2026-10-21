// Account and sign-in operations (ADR-037). Public routes accept anonymous callers; `me`, `logout` and `logout-all`
// require a principal. Browser sessions and personal access tokens are managed in auth-sessions.ts.
import {
  AuthEmailRequestSchema,
  AuthLoginRequestSchema,
  AuthPasswordResetRequestSchema,
  AuthSignupRequestSchema,
  AuthUserSchema,
  AuthVerifyRequestSchema,
} from "@aporia/core/generated";
import type { AuthApi, LoginResult } from "../../application/auth/auth-api.js";
import type { PasswordIssue } from "../../application/auth/password-policy.js";
import { unauthorized } from "../access.js";
import { accountView } from "../auth-views.js";
import { SECURE_COOKIES, type CookiePolicy } from "../cookies.js";
import { HttpProblem, type ProblemIssue } from "../problem.js";
import { defineRoute, type RouteEntry } from "../route.js";
import {
  oauthCallbackQuerySchema,
  oauthParamsSchema,
  oauthStartQuerySchema,
} from "../schemas/auth-requests.js";

export interface AuthRouteDeps {
  readonly auth: AuthApi;
  /** Public origin of the web app. OAuth finishes by redirecting the browser here. */
  readonly webOrigin: string;
  readonly clock: () => Date;
  /** Cookie names and attributes. Defaults to the __Host- secure policy. */
  readonly cookies?: CookiePolicy | undefined;
}

function cookiesOf(deps: AuthRouteDeps): CookiePolicy {
  return deps.cookies ?? SECURE_COOKIES;
}

export function authRoutes(deps: AuthRouteDeps): readonly RouteEntry[] {
  return [
    signupRoute(deps),
    verifyRoute(deps),
    resendRoute(deps),
    forgotRoute(deps),
    resetRoute(deps),
    loginRoute(deps),
    logoutRoute(deps),
    logoutAllRoute(deps),
    meRoute(deps),
    oauthStartRoute(deps),
    oauthCallbackRoute(deps),
  ];
}

function weakPassword(issues: readonly PasswordIssue[]): HttpProblem {
  const issueOf = (issue: PasswordIssue): ProblemIssue => ({
    source: "body",
    path: "password",
    message: issue,
  });
  return new HttpProblem(
    { status: 422, code: "weak-password", title: "Password too weak" },
    "Choose a stronger password",
    issues.map(issueOf),
  );
}

function invalidToken(message: string): HttpProblem {
  return new HttpProblem(
    { status: 422, code: "invalid-token", title: "Invalid or expired link" },
    message,
  );
}

function loginProblem(result: Exclude<LoginResult, { readonly kind: "ok" }>): HttpProblem {
  if (result.kind === "locked") {
    return new HttpProblem(
      { status: 429, code: "rate-limited", title: "Too many attempts" },
      "Too many failed sign-ins; try again later",
      [],
      { "retry-after": String(result.retryAfterSeconds) },
    );
  }
  if (result.kind === "unverified") {
    return new HttpProblem(
      { status: 401, code: "email-not-verified", title: "Email not verified" },
      "Verify your email before signing in",
    );
  }
  return new HttpProblem(
    { status: 401, code: "invalid-credentials", title: "Invalid credentials" },
    "Email or password is incorrect",
  );
}

function oauthNotConfigured(): HttpProblem {
  return new HttpProblem(
    { status: 404, code: "oauth-not-configured", title: "Provider not available" },
    "This sign-in provider is not available",
  );
}

function oauthFailure(reason: string): HttpProblem {
  if (reason === "not-configured") return oauthNotConfigured();
  return new HttpProblem(
    { status: 400, code: "oauth-failed", title: "Sign-in failed" },
    `The provider sign-in did not complete (${reason})`,
  );
}

function signupRoute(deps: AuthRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "postAuthSignup",
    method: "post",
    path: "/auth/signup",
    access: "public",
    body: AuthSignupRequestSchema,
    responses: { 202: null },
    handler: async ({ body }) => {
      const result = await deps.auth.signup({
        email: body.email,
        password: body.password,
        displayName: body.displayName,
      });
      if (result.kind === "weak-password") throw weakPassword(result.issues);
      return { status: 202 };
    },
  });
}

function verifyRoute(deps: AuthRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "postAuthEmailVerify",
    method: "post",
    path: "/auth/email/verify",
    access: "public",
    body: AuthVerifyRequestSchema,
    responses: { 204: null },
    handler: async ({ body }) => {
      if (!(await deps.auth.verifyEmail(body.token)))
        throw invalidToken("This verification link is invalid or expired");
      return { status: 204 };
    },
  });
}

function resendRoute(deps: AuthRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "postAuthEmailResend",
    method: "post",
    path: "/auth/email/resend",
    access: "public",
    body: AuthEmailRequestSchema,
    responses: { 202: null },
    handler: async ({ body }) => {
      await deps.auth.resendVerification(body.email);
      return { status: 202 };
    },
  });
}

function forgotRoute(deps: AuthRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "postAuthPasswordForgot",
    method: "post",
    path: "/auth/password/forgot",
    access: "public",
    body: AuthEmailRequestSchema,
    responses: { 202: null },
    handler: async ({ body }) => {
      await deps.auth.requestPasswordReset(body.email);
      return { status: 202 };
    },
  });
}

function resetRoute(deps: AuthRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "postAuthPasswordReset",
    method: "post",
    path: "/auth/password/reset",
    access: "public",
    body: AuthPasswordResetRequestSchema,
    responses: { 204: null },
    handler: async ({ body }) => {
      const result = await deps.auth.resetPassword(body.token, body.password);
      if (result.kind === "invalid-token")
        throw invalidToken("This reset link is invalid or expired");
      if (result.kind === "weak-password") throw weakPassword(result.issues);
      return { status: 204, cookies: [cookiesOf(deps).clear(cookiesOf(deps).sessionName)] };
    },
  });
}

function loginRoute(deps: AuthRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "postAuthLogin",
    method: "post",
    path: "/auth/login",
    access: "public",
    body: AuthLoginRequestSchema,
    responses: { 200: AuthUserSchema },
    handler: async ({ body, client }) => {
      const result = await deps.auth.login({
        email: body.email,
        password: body.password,
        ip: client.ip,
        userAgent: client.userAgent,
      });
      if (result.kind !== "ok") throw loginProblem(result);
      return {
        status: 200,
        body: accountView(result.account),
        cookies: [
          cookiesOf(deps).session(result.sessionToken, result.sessionExpiresAt, deps.clock()),
        ],
      };
    },
  });
}

function logoutRoute(deps: AuthRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "postAuthLogout",
    method: "post",
    path: "/auth/logout",
    responses: { 204: null },
    handler: async ({ principal }) => {
      await deps.auth.logout(principal);
      return { status: 204, cookies: [cookiesOf(deps).clear(cookiesOf(deps).sessionName)] };
    },
  });
}

function logoutAllRoute(deps: AuthRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "postAuthLogoutAll",
    method: "post",
    path: "/auth/logout-all",
    responses: { 204: null },
    handler: async ({ principal }) => {
      await deps.auth.logoutAll(principal);
      return { status: 204, cookies: [cookiesOf(deps).clear(cookiesOf(deps).sessionName)] };
    },
  });
}

export function meRoute(deps: AuthRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "getAuthMe",
    method: "get",
    path: "/auth/me",
    responses: { 200: AuthUserSchema },
    handler: async ({ principal }) => {
      const account = await deps.auth.me(principal);
      if (account === undefined) throw unauthorized();
      return { status: 200, body: accountView(account) };
    },
  });
}

function oauthStartRoute(deps: AuthRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "getAuthOauthByProviderStart",
    method: "get",
    path: "/auth/oauth/{provider}/start",
    access: "public",
    params: oauthParamsSchema,
    query: oauthStartQuerySchema,
    responses: { 302: null },
    handler: async ({ params, query }) => {
      const started = await deps.auth.startOAuth(params.provider, query.next);
      if (started === undefined) throw oauthNotConfigured();
      return {
        status: 302,
        headers: { location: started.redirectTo },
        cookies: [cookiesOf(deps).oauth(started.transactionCookie)],
      };
    },
  });
}

function oauthCallbackRoute(deps: AuthRouteDeps): RouteEntry {
  return defineRoute({
    operationId: "getAuthOauthByProviderCallback",
    method: "get",
    path: "/auth/oauth/{provider}/callback",
    access: "public",
    params: oauthParamsSchema,
    query: oauthCallbackQuerySchema,
    responses: { 302: null },
    handler: async ({ params, query, client }) => {
      const result = await deps.auth.finishOAuth({
        provider: params.provider,
        code: query.code,
        state: query.state,
        error: query.error,
        transactionCookie: client.cookies[cookiesOf(deps).oauthName],
        userAgent: client.userAgent,
        ip: client.ip,
      });
      if (result.kind === "failed") throw oauthFailure(result.reason);
      return {
        status: 302,
        headers: { location: new URL(result.next, deps.webOrigin).toString() },
        cookies: [
          cookiesOf(deps).session(result.sessionToken, result.sessionExpiresAt, deps.clock()),
          cookiesOf(deps).clear(cookiesOf(deps).oauthName),
        ],
      };
    },
  });
}
