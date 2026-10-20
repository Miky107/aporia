import type { Attributes, RuntimeSpan, RuntimeTracer } from "../ports/tracer.js";

const noopSpan: RuntimeSpan = {
  setAttributes: () => undefined,
  startChild: () => noopSpan,
  end: () => undefined,
};

export const noopTracer: RuntimeTracer = { startSpan: () => noopSpan };

export interface FinishedSpan {
  readonly name: string;
  readonly parent?: string;
  readonly attributes: Attributes;
  readonly status: "ok" | "error" | "unset";
  readonly traceparent?: string;
}

export interface MemoryTracer extends RuntimeTracer {
  readonly spans: readonly FinishedSpan[];
}

export function createMemoryTracer(): MemoryTracer {
  const spans: FinishedSpan[] = [];
  const open = (name: string, parent: string | undefined, initial: Attributes, traceparent?: string): RuntimeSpan => {
    let attributes: Attributes = initial;
    return {
      setAttributes: (extra) => {
        attributes = { ...attributes, ...extra };
      },
      startChild: (childName, attrs = {}) => open(childName, name, attrs),
      end: (status) => {
        spans.push({ name, ...(parent === undefined ? {} : { parent }), attributes, status, ...(traceparent === undefined ? {} : { traceparent }) });
      },
    };
  };
  return { spans, startSpan: (name, attrs = {}, traceparent) => open(name, undefined, attrs, traceparent) };
}
