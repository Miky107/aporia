import { summarize } from "./summary";
import type { RunReport } from "./types";

export function toJson(report: RunReport): string {
  return `${JSON.stringify({ ...report, summary: summarize(report) }, null, 2)}\n`;
}
