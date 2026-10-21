import type { Attributes, RuntimeSpan, RuntimeTracer } from "@aporia/model-runtime";

export const REDACTED = "[redacted]";

/** Keys shorter than this are not scrubbed: replacing a few characters would mangle ordinary text and hide nothing. */
const MIN_SCRUBBED_LENGTH = 8;

/** Replaces every occurrence of a learner key in `text`; provider errors sometimes echo the key they rejected. */
export function redactKeys(text: string, keys: readonly string[]): string {
  return keys
    .filter((key) => key.length >= MIN_SCRUBBED_LENGTH)
    .reduce((scrubbed, key) => scrubbed.split(key).join(REDACTED), text);
}

function redactAttributes(
  attributes: Attributes | undefined,
  keys: readonly string[],
): Attributes | undefined {
  if (attributes === undefined) return undefined;
  return Object.fromEntries(
    Object.entries(attributes).map(([name, value]) => [
      name,
      typeof value === "string" ? redactKeys(value, keys) : value,
    ]),
  );
}

function redactingSpan(span: RuntimeSpan, keys: readonly string[]): RuntimeSpan {
  return {
    setAttributes: (attributes) => {
      span.setAttributes(redactAttributes(attributes, keys) ?? {});
    },
    startChild: (name, attributes) =>
      redactingSpan(span.startChild(name, redactAttributes(attributes, keys)), keys),
    end: (status) => {
      span.end(status);
    },
  };
}

/** Span attributes are structured today (ids, counts, error kinds); this keeps a future free-text one from leaking a key. */
export function redactingTracer(tracer: RuntimeTracer, keys: readonly string[]): RuntimeTracer {
  return {
    startSpan: (name, attributes, traceparent) =>
      redactingSpan(tracer.startSpan(name, redactAttributes(attributes, keys), traceparent), keys),
  };
}
