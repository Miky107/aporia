/** Codes in `limits.errors[]` of expression.yaml plus the three runtime-limit/syntax codes. */
export const CONTRACT_ERROR_CODES = [
  "division_by_zero",
  "domain",
  "unit_mismatch",
  "unknown_identifier",
  "arity",
] as const;

export const EXTRA_ERROR_CODES = ["syntax", "max_depth", "timeout"] as const;

export type ExprErrorCode = (typeof CONTRACT_ERROR_CODES)[number] | (typeof EXTRA_ERROR_CODES)[number];

export class ExprError extends Error {
  readonly code: ExprErrorCode;
  /** Character offset in the source when known. */
  readonly position: number | undefined;

  constructor(code: ExprErrorCode, message: string, position?: number) {
    super(message);
    this.name = "ExprError";
    this.code = code;
    this.position = position;
  }
}

export type Result<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: ExprError };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = (error: ExprError): Result<never> => ({ ok: false, error });

/** Runs `fn`, converting a thrown ExprError into a Result; any other throw is rethrown. */
export function attempt<T>(fn: () => T): Result<T> {
  try {
    return ok(fn());
  } catch (error) {
    if (error instanceof ExprError) return fail(error);
    throw error;
  }
}
