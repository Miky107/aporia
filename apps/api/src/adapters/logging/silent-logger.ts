import type { Logger } from "../../ports/observability.js";

const NOOP = (): void => undefined;

export const silentLogger: Logger = {
  debug: NOOP,
  info: NOOP,
  warn: NOOP,
  error: NOOP,
};
