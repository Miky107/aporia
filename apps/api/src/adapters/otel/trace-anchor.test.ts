import { trace } from "@opentelemetry/api";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "../system/telemetry-keys.js";
import { anchorContext, anchorIds } from "./trace-anchor.js";

const KEY = "session-1:turn-1";

describe("anchorIds", () => {
  it("takes the trace id from the first 32 hex chars of the key digest", () => {
    expect(anchorIds(KEY).traceId).toBe(sha256Hex(KEY).slice(0, 32));
  });

  it("takes the anchor span id from hex 32 to 48 of the same digest", () => {
    expect(anchorIds(KEY).spanId).toBe(sha256Hex(KEY).slice(32, 48));
  });

  it("is deterministic and differs between keys", () => {
    expect(anchorIds(KEY)).toEqual(anchorIds(KEY));
    expect(anchorIds(KEY).traceId).not.toBe(anchorIds("session-1:turn-2").traceId);
  });
});

describe("anchorContext", () => {
  it("is a remote, sampled parent with the derived ids", () => {
    const span = trace.getSpanContext(anchorContext(KEY));
    expect(span).toMatchObject({ ...anchorIds(KEY), traceFlags: 1, isRemote: true });
  });
});
