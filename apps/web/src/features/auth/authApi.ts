import { z } from "zod";

// Generated from contracts/ (pnpm contracts:build) and exported by @aporia/core.
import {
  AuthPersonalTokenCreatedSchema,
  AuthPersonalTokenSchema,
  AuthSessionSchema,
  AuthUserSchema,
} from "@aporia/core/generated";
import type {
  AuthEmailRequest,
  AuthLoginRequest,
  AuthPasswordResetRequest,
  AuthPersonalToken,
  AuthPersonalTokenCreated,
  AuthPersonalTokenRequest,
  AuthSession,
  AuthSignupRequest,
  AuthUser,
  AuthVerifyRequest,
} from "@aporia/core/generated";
import { requestJson, sendRequest } from "../session/api/http";
import type { FetchLike } from "../session/api/http";

export type {
  AuthEmailRequest,
  AuthLoginRequest,
  AuthPasswordResetRequest,
  AuthPersonalToken,
  AuthPersonalTokenCreated,
  AuthPersonalTokenRequest,
  AuthSession,
  AuthSignupRequest,
  AuthUser,
  AuthVerifyRequest,
};

// Every call goes through sendRequest, which sends credentials: "include" and never an Authorization header.
// The session lives in an HTTP-only cookie that the API sets on sign-in; this module never sees a token.

/** Creates an account. The API answers 202 whether or not the email is already registered. */
export async function signup(input: AuthSignupRequest, fetchImpl?: FetchLike): Promise<void> {
  await sendRequest(
    { method: "POST", path: "/auth/signup", body: input, okStatuses: [202] },
    fetchImpl,
  );
}

/** Signs in and sets the session cookie. Resolves with the account the API reports. */
export function login(input: AuthLoginRequest, fetchImpl?: FetchLike): Promise<AuthUser> {
  return requestJson(
    { method: "POST", path: "/auth/login", body: input, okStatuses: [200] },
    AuthUserSchema,
    fetchImpl,
  );
}

/** Ends the current session. */
export async function logout(fetchImpl?: FetchLike): Promise<void> {
  await sendRequest({ method: "POST", path: "/auth/logout", okStatuses: [204] }, fetchImpl);
}

/** The signed-in account. Rejects with an ApiError whose status is 401 when there is no session. */
export function currentUser(fetchImpl?: FetchLike): Promise<AuthUser> {
  return requestJson(
    { method: "GET", path: "/auth/me", okStatuses: [200] },
    AuthUserSchema,
    fetchImpl,
  );
}

/** Emails a password-reset link. The API answers 202 whether or not the account exists. */
export async function requestPasswordReset(
  input: AuthEmailRequest,
  fetchImpl?: FetchLike,
): Promise<void> {
  await sendRequest(
    { method: "POST", path: "/auth/password/forgot", body: input, okStatuses: [202] },
    fetchImpl,
  );
}

/** Sets a new password with a one-time reset token. Revokes every session and token of the account. */
export async function resetPassword(
  input: AuthPasswordResetRequest,
  fetchImpl?: FetchLike,
): Promise<void> {
  await sendRequest(
    { method: "POST", path: "/auth/password/reset", body: input, okStatuses: [204] },
    fetchImpl,
  );
}

/** Confirms an email address with a one-time token. Tokens are single use. */
export async function verifyEmail(input: AuthVerifyRequest, fetchImpl?: FetchLike): Promise<void> {
  await sendRequest(
    { method: "POST", path: "/auth/email/verify", body: input, okStatuses: [204] },
    fetchImpl,
  );
}

/** Emails a fresh verification link. The API answers 202 whether or not the account exists or needs one. */
export async function resendVerification(
  input: AuthEmailRequest,
  fetchImpl?: FetchLike,
): Promise<void> {
  await sendRequest(
    { method: "POST", path: "/auth/email/resend", body: input, okStatuses: [202] },
    fetchImpl,
  );
}

/** The browser sessions of the current account, most recently used first. */
export function listSessions(fetchImpl?: FetchLike): Promise<AuthSession[]> {
  return requestJson(
    { method: "GET", path: "/auth/sessions", okStatuses: [200] },
    z.array(AuthSessionSchema),
    fetchImpl,
  );
}

/** Revokes every browser session of the account except the one that made the request. */
export async function revokeOtherSessions(fetchImpl?: FetchLike): Promise<void> {
  await sendRequest({ method: "DELETE", path: "/auth/sessions", okStatuses: [204] }, fetchImpl);
}

/** Metadata of the personal access tokens of the account. Secrets are never listed. */
export function listPersonalTokens(fetchImpl?: FetchLike): Promise<AuthPersonalToken[]> {
  return requestJson(
    { method: "GET", path: "/auth/tokens", okStatuses: [200] },
    z.array(AuthPersonalTokenSchema),
    fetchImpl,
  );
}

/** Creates a personal access token. The secret in the response is shown once and never returned again. */
export function createPersonalToken(
  input: AuthPersonalTokenRequest,
  fetchImpl?: FetchLike,
): Promise<AuthPersonalTokenCreated> {
  return requestJson(
    { method: "POST", path: "/auth/tokens", body: input, okStatuses: [201] },
    AuthPersonalTokenCreatedSchema,
    fetchImpl,
  );
}

/** Revokes one personal access token by id. */
export async function revokePersonalToken(id: string, fetchImpl?: FetchLike): Promise<void> {
  await sendRequest(
    { method: "DELETE", path: `/auth/tokens?id=${encodeURIComponent(id)}`, okStatuses: [204] },
    fetchImpl,
  );
}
