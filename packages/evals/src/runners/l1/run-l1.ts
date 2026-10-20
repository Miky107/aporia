import { judgeNotes } from "../../judge/notes";
import { loadCases } from "../../cases/load";
import { loadSuites } from "../../suites/load";
import { NULL_SINK, type ResultSink } from "../../report/sink";
import type { RunReport } from "../../report/types";
import { runBounded } from "../../scheduler/run-bounded";
import { DEFAULT_CONCURRENCY, DEFAULT_TIMEOUT_MS, type SchedulerConfig } from "../../scheduler/config";
import { deferredNote, partitionGraders } from "./deferral";
import { loadOutputSchema } from "./output-schema";
import { failedCase, runCase } from "./run-case";
import { gatedSuites, selectedCases, type Selection } from "./selection";
import { createSuiteLedger } from "./suite-gates";
import type { TaskExecutor } from "./task-executor";

export interface RunL1Options {
  readonly contractsDir: string;
  readonly evalsDir: string;
  readonly executor: TaskExecutor;
  readonly selection?: Selection;
  readonly scheduler?: SchedulerConfig;
  /** Receives each result as it completes. */
  readonly sink?: ResultSink;
  readonly signal?: AbortSignal;
}

const DEFAULT_SCHEDULER: SchedulerConfig = { concurrency: DEFAULT_CONCURRENCY, timeoutMs: DEFAULT_TIMEOUT_MS };

function memoize<A extends string, R>(load: (key: A) => Promise<R>): (key: A) => Promise<R> {
  const cache = new Map<A, Promise<R>>();
  return (key) => {
    const cached = cache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const loaded = load(key);
    cache.set(key, loaded);
    return loaded;
  };
}

/**
 * L1 (ADR-021, R-09): runs the selected task cases through the executor with bounded concurrency, grades each output,
 * streams results to the sink, aggregates them per suite and gates every suite. An empty selection fails its gates.
 */
export async function runL1(options: RunL1Options): Promise<RunReport> {
  const selection = options.selection ?? {};
  const [cases, suites] = await Promise.all([loadCases(options.evalsDir), loadSuites(options.contractsDir)]);
  const selected = selectedCases(cases, suites.filter((s) => selection.suites?.includes(s.id) !== false), selection);
  const gated = gatedSuites(suites, selected, selection);
  const plans = selected.map((evalCase) => ({ evalCase, ...partitionGraders(evalCase.graders) }));
  const runnable = plans.filter((plan) => plan.runnable.length > 0).map((plan) => plan.evalCase);
  const ledger = createSuiteLedger(gated);
  const sink = options.sink ?? NULL_SINK;
  const schemaFor = memoize(async (task: string) => loadOutputSchema(options.contractsDir, task));
  const results = await runBounded(
    runnable,
    {
      ...(options.scheduler ?? DEFAULT_SCHEDULER),
      ...(options.signal === undefined ? {} : { signal: options.signal }),
      onError: failedCase,
      onResult: async (result, index) => {
        ledger.add(runnable[index] as (typeof runnable)[number], result);
        await sink.write(result);
      },
    },
    (evalCase, signal) => runCase(evalCase, options.executor, schemaFor, signal),
  );
  const skipped = plans.length - runnable.length;
  return {
    level: "l1",
    results,
    gates: ledger.outcomes(),
    notes: [
      `executor: ${options.executor.name}`,
      `${String(cases.length)} eval cases, ${String(selected.length)} selected${skipped > 0 ? ` (${String(skipped)} skipped: all graders deferred)` : ""}`,
      ...plans.filter((plan) => plan.deferred.length > 0).map((plan) => deferredNote(plan.evalCase.id, plan.deferred)),
      ...judgeNotes(runnable, results),
    ],
  };
}
