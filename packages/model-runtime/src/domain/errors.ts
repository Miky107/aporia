export type ErrorKind =
  | "rate_limit" | "overloaded" | "server" | "timeout" | "stall" | "network"
  | "context_overflow" | "auth" | "quota" | "invalid_request" | "refusal" | "aborted";

export interface RuntimeError {
  readonly kind: ErrorKind;
  readonly retryable: boolean;
  readonly retryAfterMs?: number;
  readonly status?: number;
  readonly message: string;
}

/** Declarative error policy: `retryable` means a same-model transport retry is allowed. */
export const ERROR_POLICY: Readonly<Record<ErrorKind, { readonly retryable: boolean }>> = {
  rate_limit: { retryable: true },
  overloaded: { retryable: true },
  server: { retryable: true },
  timeout: { retryable: true },
  network: { retryable: true },
  stall: { retryable: false },
  context_overflow: { retryable: false },
  auth: { retryable: false },
  quota: { retryable: false },
  invalid_request: { retryable: false },
  refusal: { retryable: false },
  aborted: { retryable: false },
};

export interface ErrorExtras { readonly retryAfterMs?: number; readonly status?: number }

export function runtimeError(kind: ErrorKind, message: string, extras: ErrorExtras = {}): RuntimeError {
  return {
    kind,
    retryable: ERROR_POLICY[kind].retryable,
    message,
    ...(extras.retryAfterMs === undefined ? {} : { retryAfterMs: extras.retryAfterMs }),
    ...(extras.status === undefined ? {} : { status: extras.status }),
  };
}

export type TaskErrorKind =
  | "invalid_output" | "provider_unavailable" | "budget_exhausted" | "deadline" | "aborted" | "no_route" | "context_overflow";

export interface TaskError {
  readonly kind: TaskErrorKind;
  readonly causes: readonly RuntimeError[];
}
