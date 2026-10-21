import { SpanStatusCode, context, trace, type Context, type Span } from "@opentelemetry/api";
import type { SpanHandle, SpanOptions, Tracer } from "../../ports/observability.js";
import { anchorContext } from "./trace-anchor.js";

/** The instrumentation scope of every span the api records. */
export const OTEL_INSTRUMENTATION_NAME = "aporia-api";

function toHandle(span: Span): SpanHandle {
  return { setAttribute: (key, value) => span.setAttribute(key, value) };
}

function recordFailure(span: Span, error: unknown): void {
  span.recordException(error instanceof Error ? error : new Error(String(error)));
  span.setStatus({ code: SpanStatusCode.ERROR });
}

function parentContext(options: SpanOptions | undefined): Context {
  return options?.traceKey === undefined ? context.active() : anchorContext(options.traceKey);
}

export function createOtelTracer(instrumentationName: string): Tracer {
  const otelTracer = trace.getTracer(instrumentationName);
  return {
    withSpan: (name, attributes, work, options) =>
      otelTracer.startActiveSpan(name, { attributes }, parentContext(options), async (span) => {
        try {
          return await work(toHandle(span));
        } catch (error) {
          recordFailure(span, error);
          throw error;
        } finally {
          span.end();
        }
      }),
    withSpanSync: (name, attributes, work, options) =>
      otelTracer.startActiveSpan(name, { attributes }, parentContext(options), (span) => {
        try {
          return work(toHandle(span));
        } catch (error) {
          recordFailure(span, error);
          throw error;
        } finally {
          span.end();
        }
      }),
  };
}
