import { summaryDoc } from "./summary-doc";
import type { RunReport } from "./types";

/** The full report as JSON: results, notes, gates and the summary document. */
export function toJson(report: RunReport): string {
  return `${JSON.stringify({ ...report, summary: summaryDoc(report) }, null, 2)}\n`;
}

/** The summary alone, for CI artifacts. */
export function toSummaryJson(report: RunReport): string {
  return `${JSON.stringify(summaryDoc(report), null, 2)}\n`;
}
