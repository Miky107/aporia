import type { MessageKey } from "../../i18n/en";
import { t } from "../../i18n/t";
import { ApiError } from "../session/api/http";

/**
 * Problem codes (the suffix of the API's problem `type`, https://aporia.dev/problems/<code>) that have their own line.
 * A code decides the message before the status does, so a 401 for an unverified email never reads as a wrong password.
 */
const CODE_MESSAGES: Readonly<Record<string, MessageKey>> = {
  "email-not-verified": "auth.error.emailNotVerified",
  "invalid-credentials": "auth.error.invalidCredentials",
  "invalid-token": "auth.error.invalidLink",
  "weak-password": "auth.error.weakPassword",
  unprocessable: "auth.error.invalid",
  "validation-failed": "auth.error.invalid",
};

/** The machine code of the problem the API answered with, or null for anything that is not a problem response. */
export function authErrorCode(error: unknown): string | null {
  return error instanceof ApiError ? error.code : null;
}

/** True when sign-in failed only because the address is not verified yet; the page then offers a fresh link. */
export function isEmailNotVerified(error: unknown): boolean {
  return authErrorCode(error) === "email-not-verified";
}

/**
 * One line for the learner after a failed auth call. The API's problem code decides the message and the status is
 * the fallback for failures without a known code. `unauthorized` words a bare 401, which means wrong credentials on
 * sign-in and no session everywhere else, so the caller chooses it.
 */
export function authErrorMessage(
  error: unknown,
  unauthorized: MessageKey = "auth.error.unauthorized",
): string {
  if (error instanceof TypeError) {
    return t("auth.error.network");
  }
  if (!(error instanceof ApiError)) {
    return t("auth.error.generic");
  }
  if (isRateLimited(error)) {
    return rateLimitMessage(error.retryAfterSeconds);
  }
  const byCode = error.code === null ? undefined : CODE_MESSAGES[error.code];
  return t(byCode ?? statusMessage(error.status, unauthorized));
}

/** An API timestamp as the learner's local date and time. */
export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString();
}

function statusMessage(status: number, unauthorized: MessageKey): MessageKey {
  if (status === 401) {
    return unauthorized;
  }
  return status === 400 || status === 422 ? "auth.error.invalid" : "auth.error.generic";
}

function isRateLimited(error: ApiError): boolean {
  return error.code === "rate-limited" || error.status === 429;
}

function rateLimitMessage(seconds: number | null): string {
  return seconds === null
    ? t("auth.error.rateLimited")
    : t("auth.error.rateLimitedSeconds", { seconds });
}
