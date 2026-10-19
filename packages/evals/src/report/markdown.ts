import { summarize } from "./summary";
import type { CheckResult, Level, RunReport } from "./types";

const LEVEL_TITLES: Readonly<Record<Level, string>> = {
  l0: "L0 contracts",
  l1: "L1 task evals",
  l2: "L2 session evals",
};

/** Renders a report as Markdown: a heading, a summary line, a results table and any notes. */
export function toMarkdown(report: RunReport): string {
  const summary = summarize(report);
  const percent = (summary.passRate * 100).toFixed(1);
  const lines = [
    `## ${LEVEL_TITLES[report.level]}`,
    "",
    `${String(summary.passed)}/${String(summary.total)} passed (${percent}%)`,
    "",
    "| Check | Result | Score | Details |",
    "| --- | --- | --- | --- |",
    ...report.results.map(toRow),
    ...report.notes.flatMap((note) => ["", `> ${note}`]),
  ];
  return `${lines.join("\n")}\n`;
}

function toRow(result: CheckResult): string {
  const status = result.pass ? "PASS" : "FAIL";
  return `| ${escapeCell(result.id)} | ${status} | ${result.score.toFixed(2)} | ${escapeCell(result.details)} |`;
}

function escapeCell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}
