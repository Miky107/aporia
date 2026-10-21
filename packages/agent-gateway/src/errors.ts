import type { GatewayErrorCode } from "./ports";

/** Error carrying a stable code so callers can branch without parsing messages. */
export class GatewayError extends Error {
  readonly code: GatewayErrorCode;

  constructor(code: GatewayErrorCode, message: string) {
    super(message);
    this.name = "GatewayError";
    this.code = code;
  }
}

/** Wraps any thrown value as a GatewayError, keeping the original message. */
export function toGatewayError(error: unknown, fallback: GatewayErrorCode): GatewayError {
  if (error instanceof GatewayError) return error;
  const message = error instanceof Error ? error.message : String(error);
  return new GatewayError(fallback, message);
}
