import type { GateOutcome } from "../gates/types";
import { summaryDoc } from "./summary-doc";
import type { CheckResult, Level, RunReport } from "./types";

const LEVEL_TITLES: Readonly<Record<Level, string>> = {
  l0: "L0 contracts",
  l1: "L1 task evals",
  l2: "L2 session evals",
  simulate: "Learner simulator",
};

/** Renders a report as Markdown: a heading, a summary line, suite gates, a results table and any notes. */
export function toMarkdown(report: RunReport): string {
  const summary = summaryDoc(report);
  const percent = (summary.passRate * 100).toFixed(1);
  const lines = [
    `## ${LEVEL_TITLES[report.level]}`,
    "",
    `${String(summary.passed)}/${String(summary.total)} passed (${percent}%)${latencyText(summary.latencyMs)}`,
    ...gatesSection(summary.gates),
    "",
    "| Check | Result | Score | Details |",
    "| --- | --- | --- | --- |",
    ...report.results.map(toRow),
    ...report.notes.flatMap((note) => ["", `> ${note}`]),
  ];
  return `${lines.join("\n")}\n`;
}

function latencyText(latency: {
  readonly p50: number | null;
  readonly p95: number | null;
}): string {
  return latency.p50 === null || latency.p95 === null
    ? ""
    : `, latency p50 ${latency.p50.toFixed(0)} ms, p95 ${latency.p95.toFixed(0)} ms`;
}

function gatesSection(gates: readonly GateOutcome[]): string[] {
  if (gates.length === 0) {
    return [];
  }
  return [
    "",
    "| Suite | Gate | Cases | Failed checks |",
    "| --- | --- | --- | --- |",
    ...gates.map((gate) => {
      const failed = gate.checks
        .filter((check) => !check.pass)
        .map((check) => `${check.metric}: ${check.reason}`);
      return `| ${gate.suiteId} | ${gate.pass ? "PASS" : "FAIL"} | ${String(gate.cases)} | ${escapeCell(failed.join("; ") || "-")} |`;
    }),
  ];
}

function toRow(result: CheckResult): string {
  const status = result.pass ? "PASS" : "FAIL";
  return `| ${escapeCell(result.id)} | ${status} | ${result.score.toFixed(2)} | ${escapeCell(result.details)} |`;
}

function escapeCell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}
