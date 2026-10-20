import { createAggregator } from "../aggregate/aggregate";
import { summarize, type ReportSummary } from "./summary";
import type { RunReport } from "./types";

export interface SummaryDoc extends ReportSummary {
  readonly level: string;
  readonly latencyMs: { readonly p50: number | null; readonly p95: number | null };
  readonly costMicroUsd: number;
  readonly byTask: Readonly<Record<string, { readonly passed: number; readonly failed: number }>>;
  readonly gates: NonNullable<RunReport["gates"]>;
  readonly gatesPassed: boolean;
}

/** Builds the run summary in one pass over the results, using the same aggregator the gates use. */
export function summaryDoc(report: RunReport): SummaryDoc {
  const aggregator = createAggregator();
  report.results.forEach((result) => {
    aggregator.add(result);
  });
  const view = aggregator.view;
  const gates = report.gates ?? [];
  return {
    ...summarize(report),
    level: report.level,
    latencyMs: { p50: view.latencyMs.quantile(0.5) ?? null, p95: view.latencyMs.quantile(0.95) ?? null },
    costMicroUsd: view.costMicroUsd.sum,
    byTask: Object.fromEntries([...view.tasks].map(([task, tally]) => [task, { passed: tally.pass, failed: tally.fail }])),
    gates,
    gatesPassed: gates.every((gate) => gate.pass),
  };
}
