import { ConsoleSpanExporter, SimpleSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";

export interface OtelHandle {
  shutdown(): Promise<void>;
}

const NOOP_HANDLE: OtelHandle = { shutdown: () => Promise.resolve() };

/** Registers a global tracer provider that prints spans to stdout. Disabled unless OTEL_ENABLED is set. */
export function startOtel(enabled: boolean): OtelHandle {
  if (!enabled) return NOOP_HANDLE;
  const provider = new NodeTracerProvider({
    spanProcessors: [new SimpleSpanProcessor(new ConsoleSpanExporter())],
  });
  provider.register();
  return { shutdown: () => provider.shutdown() };
}
