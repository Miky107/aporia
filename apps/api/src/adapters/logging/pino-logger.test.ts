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

  it("never writes secret fields", () => {
    const lines: string[] = [];
    const logger = createPinoLogger("info", {
      write: (line: string) => {
        lines.push(line);
      },
    });
    logger.info(
      {
        apiKey: "sk-live-123456789",
        provider: { key: "sk-or-abcdefghij" },
        code_verifier: "v".repeat(43),
      },
      "stored",
    );
    const output = lines.join("");
    expect(output).not.toContain("sk-live-123456789");
    expect(output).not.toContain("sk-or-abcdefghij");
    expect(output).not.toContain("v".repeat(43));
    expect(output).toContain("[redacted]");
  });

  it("silent logger ignores every level", () => {
    expect(() => {
      silentLogger.info({ a: 1 }, "ignored");
    }).not.toThrow();
  });
});
