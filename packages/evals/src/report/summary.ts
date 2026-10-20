import type { RunReport } from "./types";

export interface ReportSummary {
  readonly total: number;
  readonly passed: number;
  readonly failed: number;
  /** Passed over total; an empty run is 0, so that it can never pass a gate. */
  readonly passRate: number;
}

export function summarize(report: RunReport): ReportSummary {
  const total = report.results.length;
  const passed = report.results.filter((result) => result.pass).length;
  return { total, passed, failed: total - passed, passRate: total === 0 ? 0 : passed / total };
}

/** True when the run is not empty, the pass rate reaches the threshold and every suite gate passed. */
export function passesGate(report: RunReport, threshold: number): boolean {
  const gatesPass = (report.gates ?? []).every((gate) => gate.pass);
  return report.results.length > 0 && summarize(report).passRate >= threshold && gatesPass;
}
