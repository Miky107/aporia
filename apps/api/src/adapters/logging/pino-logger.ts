import pino, { type DestinationStream } from "pino";
import type { Logger } from "../../ports/observability.js";

/** Fields that may carry a secret (BYOK keys, PKCE verifiers, auth headers); they are never written, whoever logs them. */
export const REDACTED_LOG_PATHS = [
  "apiKey",
  "*.apiKey",
  "key",
  "*.key",
  "code_verifier",
  "*.code_verifier",
  "codeVerifier",
  "*.codeVerifier",
  "authorization",
  "*.authorization",
  "*.headers.authorization",
];

/** Structured JSON logger. The level is typically read from LOG_LEVEL. Tests pass a destination to read the output. */
export function createPinoLogger(level: string, destination?: DestinationStream): Logger {
  const options = {
    level,
    base: { service: "aporia-api" },
    redact: { paths: REDACTED_LOG_PATHS, censor: "[redacted]" },
  };
  const base = destination === undefined ? pino(options) : pino(options, destination);
  return {
    debug: (fields, message) => {
      base.debug(fields, message);
    },
    info: (fields, message) => {
      base.info(fields, message);
    },
    warn: (fields, message) => {
      base.warn(fields, message);
    },
    error: (fields, message) => {
      base.error(fields, message);
    },
  };
}
