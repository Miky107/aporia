import { SpanStatusCode, trace, type Span } from "@opentelemetry/api";
import type { SpanHandle, Tracer } from "../../ports/observability.js";

function toHandle(span: Span): SpanHandle {
  return { setAttribute: (key, value) => span.setAttribute(key, value) };
}

function recordFailure(span: Span, error: unknown): void {
  span.recordException(error instanceof Error ? error : new Error(String(error)));
  span.setStatus({ code: SpanStatusCode.ERROR });
}

export function createOtelTracer(instrumentationName: string): Tracer {
  const otelTracer = trace.getTracer(instrumentationName);
  return {
    withSpan: (name, attributes, work) =>
      otelTracer.startActiveSpan(name, { attributes }, async (span) => {
        try {
          return await work(toHandle(span));
        } catch (error) {
          recordFailure(span, error);
          throw error;
        } finally {
          span.end();
        }
      }),
  };
}
