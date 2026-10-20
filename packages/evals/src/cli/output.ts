import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createJsonlSink, NULL_SINK, toMarkdown, toSummaryJson, type ResultSink } from "../report/index";
import type { RunReport } from "../report/types";
import type { Level } from "./args";

export interface RunOutput {
  readonly sink: ResultSink;
  /** Persists what the sink did not stream (L0 and L2 results arrive as a batch), then the summary files. */
  finish(report: RunReport): Promise<void>;
}

/** Without `--out` nothing is written; with it, `results.jsonl` streams and the summary files land at the end. */
export function createRunOutput(out: string | undefined, level: Level): RunOutput {
  if (out === undefined) return { sink: NULL_SINK, finish: () => Promise.resolve() };
  const sink = createJsonlSink(join(out, "results.jsonl"));
  const streamed = level === "l1";
  return {
    sink,
    async finish(report): Promise<void> {
      if (!streamed) {
        for (const result of report.results) await sink.write(result);
      }
      await sink.close();
      await mkdir(out, { recursive: true });
      await Promise.all([writeFile(join(out, "summary.json"), toSummaryJson(report), "utf8"), writeFile(join(out, "report.md"), toMarkdown(report), "utf8")]);
    },
  };
}
