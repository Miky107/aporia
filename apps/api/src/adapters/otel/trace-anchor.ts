import { ROOT_CONTEXT, TraceFlags, trace, type Context } from "@opentelemetry/api";
import { sha256Hex } from "../system/telemetry-keys.js";

const TRACE_ID_LENGTH = 32;
const ANCHOR_SPAN_ID_START = 32;
const ANCHOR_SPAN_ID_END = 48;

export interface AnchorIds {
  readonly traceId: string;
  readonly spanId: string;
}

/** Trace id (first 32 hex) and anchor span id (hex 32..48) derived from one digest of the key. */
export function anchorIds(traceKey: string): AnchorIds {
  const digest = sha256Hex(traceKey);
  return {
    traceId: digest.slice(0, TRACE_ID_LENGTH),
    spanId: digest.slice(ANCHOR_SPAN_ID_START, ANCHOR_SPAN_ID_END),
  };
}

/** A remote, sampled parent context: spans started under it join the trace derived from the key. */
export function anchorContext(traceKey: string): Context {
  const { traceId, spanId } = anchorIds(traceKey);
  return trace.setSpanContext(ROOT_CONTEXT, {
    traceId,
    spanId,
    traceFlags: TraceFlags.SAMPLED,
    isRemote: true,
  });
}
