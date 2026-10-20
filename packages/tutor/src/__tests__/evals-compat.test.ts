import { describe, expect, it } from "vitest";
import { createSessionDriver } from "../driver/session-driver.js";
import { createHarness, SESSION_ID, THREAD_ID } from "../testing/index.js";

/**
 * Copy of `SessionDriver` and `GoldenSession` from `@aporia/evals` (packages/evals/src/runners/l2). The tutor must not
 * depend on evals, so this compiles against a copy: if evals changes the port, evals' own adapter breaks first and this
 * copy is updated by hand. The assertion is made by the type checker, not at runtime.
 */
interface EvalsGoldenSession {
  readonly id: string;
  readonly description: string;
  readonly policies: readonly string[];
  readonly turns: readonly { readonly user: string; readonly expect: Readonly<Record<string, unknown>>; readonly graders: readonly string[] }[];
}

interface EvalsSessionDriver {
  readonly name: string;
  runSession(session: EvalsGoldenSession): Promise<readonly unknown[]>;
}

describe("evals structural compatibility", () => {
  it("the tutor's session driver is assignable to the evals SessionDriver port", () => {
    const h = createHarness();
    const driver: EvalsSessionDriver = createSessionDriver({ tutor: h.tutor, sessionId: SESSION_ID, threadId: THREAD_ID });
    expect(driver.name).toBe("tutor");
  });
});
