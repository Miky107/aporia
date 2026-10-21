import type { AporiaMetrics } from "../../ports/metrics.js";
import type { Logger } from "../../ports/observability.js";
import type {
  FunnelMetric,
  FunnelSignal,
  FunnelWrite,
  LearnerEntry,
  SessionEntry,
  ThreadEntry,
} from "./funnel-model.js";
import { reduceFunnel } from "./funnel-reducer.js";

/** The only instruments the funnel records: declared once in `adapters/metrics/registry.ts`. */
export type FunnelInstruments = Pick<AporiaMetrics, "funnelSteps" | "timeToFirstPrediction">;

/** Receives the api's signals and emits the funnel metrics. Never throws: a failed observation is logged and dropped. */
export interface FunnelObserver {
  observe(signal: FunnelSignal): void;
}

export interface FunnelObserverDeps {
  readonly metrics: FunnelInstruments;
  readonly logger: Logger;
}

/** Process-local state: idempotency survives only as long as the process does. */
export function createFunnelObserver(deps: FunnelObserverDeps): FunnelObserver {
  const maps: MutableFunnelState = {
    learners: new Map<string, LearnerEntry>(),
    threads: new Map<string, ThreadEntry>(),
    sessions: new Map<string, SessionEntry>(),
  };

  return {
    observe(signal) {
      try {
        const transition = reduceFunnel(maps, signal);
        for (const write of transition.writes) {
          applyWrite(write, maps);
        }
        emit(deps.metrics, transition.metrics);
      } catch (error) {
        deps.logger.warn(
          { signal: signal.kind, error: String(error) },
          "funnel observation failed",
        );
      }
    },
  };
}

/** The observer's own maps: the reducer reads them through the readonly `FunnelState` view. */
interface MutableFunnelState {
  readonly learners: Map<string, LearnerEntry>;
  readonly threads: Map<string, ThreadEntry>;
  readonly sessions: Map<string, SessionEntry>;
}

function applyWrite(write: FunnelWrite, maps: MutableFunnelState): void {
  switch (write.table) {
    case "learners":
      maps.learners.set(write.key, write.entry);
      return;
    case "threads":
      maps.threads.set(write.key, write.entry);
      return;
    case "sessions":
      maps.sessions.set(write.key, write.entry);
      return;
  }
}

/** Labels carry closed vocabularies only (the step name); learner and thread ids never reach a metric. */
function emit(instruments: FunnelInstruments, items: readonly FunnelMetric[]): void {
  for (const item of items) {
    if (item.kind === "step") {
      instruments.funnelSteps.inc({ step: item.step });
    } else {
      instruments.timeToFirstPrediction.observe(item.seconds);
    }
  }
}
