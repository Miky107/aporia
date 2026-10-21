import {
  ROOT_CONTEXT,
  SpanStatusCode,
  TraceFlags,
  context,
  trace,
  type Context,
  type Span,
  type SpanContext,
  type Tracer,
} from "@opentelemetry/api";
import type { Attributes, RuntimeSpan, RuntimeTracer } from "@aporia/model-runtime";

/** W3C trace context: version 00, trace id, parent span id, flags. */
const TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/u;

/** A remote parent from a W3C traceparent header, or undefined when the value is malformed. */
export function parseTraceparent(value: string): SpanContext | undefined {
  const match = TRACEPARENT.exec(value);
  if (match === null) return undefined;
  const [, traceId = "", spanId = "", flags = "00"] = match;
  const spanContext: SpanContext = {
    traceId,
    spanId,
    traceFlags: Number.parseInt(flags, 16) & TraceFlags.SAMPLED,
    isRemote: true,
  };
  return trace.isSpanContextValid(spanContext) ? spanContext : undefined;
}

/** Explicit remote parent when the runtime was handed a traceparent; otherwise whatever span is active (the turn). */
function parentContextOf(traceparent: string | undefined): Context {
  const remote = traceparent === undefined ? undefined : parseTraceparent(traceparent);
  return remote === undefined ? context.active() : trace.setSpanContext(ROOT_CONTEXT, remote);
}

function toRuntimeSpan(span: Span, tracer: Tracer): RuntimeSpan {
  const asParent = trace.setSpan(ROOT_CONTEXT, span);
  return {
    setAttributes: (attributes: Attributes) => {
      span.setAttributes(attributes);
    },
    startChild: (name, attributes = {}) =>
      toRuntimeSpan(tracer.startSpan(name, { attributes }, asParent), tracer),
    end: (status) => {
      if (status === "error") span.setStatus({ code: SpanStatusCode.ERROR });
      span.end();
    },
  };
}

/** Model-runtime's `ai.task.<taskId>` spans as OpenTelemetry spans, children of the turn span that is active. */
export function createOtelRuntimeTracer(instrumentationName: string): RuntimeTracer {
  const tracer = trace.getTracer(instrumentationName);
  return {
    startSpan: (name, attributes = {}, traceparent) =>
      toRuntimeSpan(tracer.startSpan(name, { attributes }, parentContextOf(traceparent)), tracer),
  };
}
