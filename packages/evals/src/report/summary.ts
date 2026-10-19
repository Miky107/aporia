import type { RunReport } from "./types";

export interface ReportSummary {
  readonly total: number;
  readonly passed: number;
  readonly failed: number;
  /** Passed over total; an empty run counts as 1 so that it never fails a gate by itself. */
  readonly passRate: number;
}

export function summarize(report: RunReport): ReportSummary {
  const total = report.results.length;
  const passed = report.results.filter((result) => result.pass).length;
  return { total, passed, failed: total - passed, passRate: total === 0 ? 1 : passed / total };
}

/** True when the pass rate reaches the threshold. A threshold of 1 requires every check to pass. */
export function passesGate(report: RunReport, threshold: number): boolean {
  return summarize(report).passRate >= threshold;
}
