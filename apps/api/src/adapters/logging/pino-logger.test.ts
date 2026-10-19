import { describe, expect, it } from "vitest";
import { createPinoLogger } from "./pino-logger.js";
import { silentLogger } from "./silent-logger.js";

describe("loggers", () => {
  it("creates a pino logger that accepts every level", () => {
    const logger = createPinoLogger("silent");
    expect(() => {
      logger.debug({}, "d");
      logger.info({}, "i");
      logger.warn({}, "w");
      logger.error({}, "e");
    }).not.toThrow();
  });

  it("silent logger ignores every level", () => {
    expect(() => {
      silentLogger.info({ a: 1 }, "ignored");
    }).not.toThrow();
  });
});
