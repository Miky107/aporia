import { checkFromErrors } from "../../report/check-result";
import type { CheckResult, RunReport } from "../../report/types";
import { checkSessionPolicies, loadPolicyIds } from "./policies";
import { loadSessions } from "./session-loader";
import type { SessionDriver } from "./session-driver";
import type { GoldenSession } from "./session-schema";
import { checkTurn } from "./turn-check";

export interface RunL2Options {
  readonly contractsDir: string;
  readonly sessionsDir: string;
  /** Without a driver (the Phase 0 default) sessions are loaded and policy-checked, but not played. */
  readonly driver?: SessionDriver;
}

/** L2 (ADR-021): golden sessions, checked turn by turn. Skeleton until a SessionDriver exists. */
export async function runL2(options: RunL2Options): Promise<RunReport> {
  const [sessions, known] = await Promise.all([
    loadSessions(options.sessionsDir),
    loadPolicyIds(options.contractsDir),
  ]);
  const policyChecks = sessions.map((session) => checkSessionPolicies(session, known));
  if (options.driver === undefined) {
    return {
      level: "l2",
      results: policyChecks,
      notes: [`no SessionDriver configured: ${String(sessions.length)} golden sessions found, 0 played`],
    };
  }
  const driver = options.driver;
  const played = await Promise.all(sessions.map(async (session) => playSession(session, driver)));
  return {
    level: "l2",
    results: [...policyChecks, ...played.flat()],
    notes: [`driver: ${driver.name}`, `${String(sessions.length)} golden sessions played`],
  };
}

async function playSession(session: GoldenSession, driver: SessionDriver): Promise<CheckResult[]> {
  try {
    const outputs = await driver.runSession(session);
    if (outputs.length !== session.turns.length) {
      return [checkFromErrors(session.id, [`driver returned ${String(outputs.length)} outputs for ${String(session.turns.length)} turns`])];
    }
    return session.turns.map((turn, index) => checkTurn(session.id, index, turn, outputs[index]));
  } catch (error) {
    return [checkFromErrors(session.id, [`driver failed: ${error instanceof Error ? error.message : String(error)}`])];
  }
}
