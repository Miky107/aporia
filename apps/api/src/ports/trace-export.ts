/** Backends a finished span can be sent to. Each one is selected from configuration (see adapters/otel). */
export const SPAN_EXPORT_TARGETS = ["otlp", "langfuse", "console"] as const;
export type SpanExportTarget = (typeof SPAN_EXPORT_TARGETS)[number];

/** The configuration subset that decides which exporters run. */
export interface TraceExportConfig {
  readonly OTEL_ENABLED: boolean;
  readonly OTEL_EXPORTER_OTLP_ENDPOINT?: string | undefined;
  readonly LANGFUSE_BASE_URL?: string | undefined;
  readonly LANGFUSE_PUBLIC_KEY?: string | undefined;
  readonly LANGFUSE_SECRET_KEY?: string | undefined;
}
