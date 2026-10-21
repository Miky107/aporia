import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import type { ConsentPolicy } from "../../ports/consent.js";
import type { TraceExportConfig } from "../../ports/trace-export.js";
import { selectSpanExportTargets } from "./export-selection.js";
import { createSpanProcessor } from "./export-targets.js";

export interface OtelHandle {
  /** Flushes buffered spans and releases the exporters. Never rejects: telemetry must not block shutdown. */
  shutdown(): Promise<void>;
}

const NOOP_HANDLE: OtelHandle = { shutdown: () => Promise.resolve() };

const ignoreFailure = (): undefined => undefined;

/**
 * Registers the global tracer provider with the exporters the configuration selects.
 * Does nothing unless OTEL_ENABLED is set. Span content is released per learner according to `consents`.
 */
export function startOtel(config: TraceExportConfig, consents: ConsentPolicy): OtelHandle {
  const targets = selectSpanExportTargets(config);
  if (targets.length === 0) return NOOP_HANDLE;
  const provider = new NodeTracerProvider({
    spanProcessors: targets.map((target) => createSpanProcessor(target, config, consents)),
  });
  provider.register();
  return {
    shutdown: async () => {
      await provider.forceFlush().catch(ignoreFailure);
      await provider.shutdown().catch(ignoreFailure);
    },
  };
}
