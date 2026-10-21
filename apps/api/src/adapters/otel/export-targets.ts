import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import {
  BatchSpanProcessor,
  ConsoleSpanExporter,
  SimpleSpanProcessor,
  type SpanExporter,
  type SpanProcessor,
} from "@opentelemetry/sdk-trace-base";
import type { ConsentPolicy } from "../../ports/consent.js";
import type { SpanExportTarget, TraceExportConfig } from "../../ports/trace-export.js";
import { createConsentGatedExporter } from "./consent-gated-exporter.js";

const OTLP_TRACES_PATH = "/v1/traces";
const LANGFUSE_TRACES_PATH = "/api/public/otel/v1/traces";

function trimTrailingSlashes(url: string): string {
  return url.replace(/\/+$/u, "");
}

/** Langfuse accepts OTLP/HTTP with HTTP basic auth made of the public and secret key. */
function langfuseAuthorization(publicKey: string, secretKey: string): string {
  return `Basic ${Buffer.from(`${publicKey}:${secretKey}`).toString("base64")}`;
}

// Builders run only for targets that selectSpanExportTargets chose, so their settings are present.
const EXPORTERS: Readonly<Record<SpanExportTarget, (config: TraceExportConfig) => SpanExporter>> = {
  otlp: (config) =>
    new OTLPTraceExporter({
      url: `${trimTrailingSlashes(config.OTEL_EXPORTER_OTLP_ENDPOINT ?? "")}${OTLP_TRACES_PATH}`,
    }),
  langfuse: (config) =>
    new OTLPTraceExporter({
      url: `${trimTrailingSlashes(config.LANGFUSE_BASE_URL ?? "")}${LANGFUSE_TRACES_PATH}`,
      headers: {
        authorization: langfuseAuthorization(
          config.LANGFUSE_PUBLIC_KEY ?? "",
          config.LANGFUSE_SECRET_KEY ?? "",
        ),
      },
    }),
  console: () => new ConsoleSpanExporter(),
};

function createSpanExporter(target: SpanExportTarget, config: TraceExportConfig): SpanExporter {
  return EXPORTERS[target](config);
}

/**
 * Console output is printed span by span for development; remote backends receive batches.
 * Every exporter sits behind the consent gate, so content attributes leave only for learners who granted trace_content.
 */
export function createSpanProcessor(
  target: SpanExportTarget,
  config: TraceExportConfig,
  consents: ConsentPolicy,
): SpanProcessor {
  const exporter = createConsentGatedExporter(createSpanExporter(target, config), consents);
  return target === "console"
    ? new SimpleSpanProcessor(exporter)
    : new BatchSpanProcessor(exporter);
}
