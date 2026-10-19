import pino from "pino";
import type { Logger } from "../../ports/observability.js";

/** Structured JSON logger. The level is typically read from LOG_LEVEL. */
export function createPinoLogger(level: string): Logger {
  const base = pino({ level, base: { service: "aporia-api" } });
  return {
    debug: (fields, message) => { base.debug(fields, message); },
    info: (fields, message) => { base.info(fields, message); },
    warn: (fields, message) => { base.warn(fields, message); },
    error: (fields, message) => { base.error(fields, message); },
  };
}
