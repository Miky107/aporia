import { checkFromErrors } from "../../report/check-result";
import type { CheckResult, RunReport } from "../../report/types";
import { DEFAULT_CONCURRENCY, DEFAULT_TIMEOUT_MS, runBounded, type SchedulerConfig } from "../../scheduler";
import { checkSessionPolicies, loadPolicyIds } from "./policies";
import { loadSessions } from "./session-loader";
import type { SessionDriver } from "./session-driver";
import type { GoldenSession } from "./session-schema";
import { checkTurn } from "./turn-check";
import { projectTurns } from "./turn-view";

export interface RunL2Options {
  readonly contractsDir: string;
  readonly sessionsDir: string;
  /** Without a driver sessions are loaded and policy-checked, but not played. */
  readonly driver?: SessionDriver;
  readonly scheduler?: SchedulerConfig;
  /** Only these session ids (all when absent). */
  readonly only?: readonly string[];
  readonly signal?: AbortSignal;
}

const failure = (id: string, message: string): CheckResult[] => [checkFromErrors(id, [message])];
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

async function playSession(session: GoldenSession, driver: SessionDriver, signal: AbortSignal): Promise<CheckResult[]> {
  try {
    const events = await driver.runSession(session, signal);
    const views = projectTurns(session.id, session.turns.length, events);
    return session.turns.map((turn, index) => checkTurn(session.id, index, turn, views[index] as (typeof views)[number]));
  } catch (error) {
    return failure(session.id, `driver failed: ${messageOf(error)}`);
  }
}

const selected = (sessions: readonly GoldenSession[], only: readonly string[] | undefined): GoldenSession[] =>
  only === undefined || only.length === 0 ? [...sessions] : sessions.filter((session) => only.includes(session.id));

/** L2 (ADR-021): golden sessions played through a driver on a bounded scheduler, checked turn by turn. */
export async function runL2(options: RunL2Options): Promise<RunReport> {
  const [all, known] = await Promise.all([loadSessions(options.sessionsDir), loadPolicyIds(options.contractsDir)]);
  const sessions = selected(all, options.only);
  const policyChecks = sessions.map((session) => checkSessionPolicies(session, known));
  const driver = options.driver;
  if (driver === undefined) {
    return { level: "l2", results: policyChecks, notes: [`no SessionDriver configured: ${String(sessions.length)} golden sessions found, 0 played`] };
  }
  const config = options.scheduler ?? { concurrency: DEFAULT_CONCURRENCY, timeoutMs: DEFAULT_TIMEOUT_MS };
  const played = await runBounded(
    sessions,
    { ...config, ...(options.signal === undefined ? {} : { signal: options.signal }), onError: (session, error) => failure(session.id, `driver failed: ${error.message}`) },
    (session, signal) => playSession(session, driver, signal),
  );
  return { level: "l2", results: [...policyChecks, ...played.flat()], notes: [`driver: ${driver.name}`, `${String(sessions.length)} golden sessions played`] };
}
