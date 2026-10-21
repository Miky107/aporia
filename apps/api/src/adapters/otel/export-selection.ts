import type { SpanExportTarget, TraceExportConfig } from "../../ports/trace-export.js";

type Selector = (config: TraceExportConfig) => boolean;

/** Remote backends in a fixed order; each is selected when its settings are present. */
const REMOTE_TARGETS: readonly (readonly [Exclude<SpanExportTarget, "console">, Selector])[] = [
  ["otlp", (config) => config.OTEL_EXPORTER_OTLP_ENDPOINT !== undefined],
  [
    "langfuse",
    (config) =>
      config.LANGFUSE_BASE_URL !== undefined &&
      config.LANGFUSE_PUBLIC_KEY !== undefined &&
      config.LANGFUSE_SECRET_KEY !== undefined,
  ],
];

/**
 * Which exporters an enabled SDK runs: every configured remote backend, or the console when none is configured.
 * Disabled tracing selects nothing.
 */
export function selectSpanExportTargets(config: TraceExportConfig): readonly SpanExportTarget[] {
  if (!config.OTEL_ENABLED) return [];
  const configured = REMOTE_TARGETS.filter(([, selects]) => selects(config)).map(
    ([target]) => target,
  );
  return configured.length > 0 ? configured : ["console"];
}
