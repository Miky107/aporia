/** Typed failure of an interaction dispatch (unknown id, malformed value). */
export type InteractionErrorCode = "unknown-interaction" | "invalid-value" | "invalid-spec";

export class InteractionError extends Error {
  readonly code: InteractionErrorCode;

  constructor(code: InteractionErrorCode, message: string) {
    super(message);
    this.name = "InteractionError";
    this.code = code;
  }
}
