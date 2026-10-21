import type { SpanHandle, Tracer } from "../../ports/observability.js";

const NOOP_SPAN: SpanHandle = { setAttribute: () => undefined };

export const noopTracer: Tracer = {
  withSpan: (_name, _attributes, work) => work(NOOP_SPAN),
  withSpanSync: (_name, _attributes, work) => work(NOOP_SPAN),
};
