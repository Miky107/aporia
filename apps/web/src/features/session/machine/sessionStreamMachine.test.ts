import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NOW } from "../../../test/fixtures";
import type { SessionEvent } from "../contracts";
import type { StreamHandlers, StreamOpener } from "../stream/streamPort";
import { createSessionStreamActor } from "./sessionStreamMachine";
import type { SessionStreamActor } from "./sessionStreamMachine";

const URL_ONE = "/api/v1/sessions/s-1/events";
const URL_TWO = "/api/v1/sessions/s-2/events";
const RETRY_DELAYS_MS = [500, 1000, 2000, 4000, 8000];

interface OpenCall {
  readonly url: string;
  readonly handlers: StreamHandlers;
  readonly close: ReturnType<typeof vi.fn<() => void>>;
}

/** Fake transport: records every open so tests can drive the handlers and check closes. */
function createTransport(): { readonly open: StreamOpener; readonly calls: OpenCall[] } {
  const calls: OpenCall[] = [];
  const open: StreamOpener = (url, handlers) => {
    const close = vi.fn<() => void>();
    calls.push({ url, handlers, close });
    return { close };
  };
  return { open, calls };
}

let transport: ReturnType<typeof createTransport>;
let actor: SessionStreamActor;

function latest(): OpenCall {
  const call = transport.calls.at(-1);
  if (call === undefined) {
    throw new Error("the stream was not opened");
  }
  return call;
}

function deltaEvent(seq: number): SessionEvent {
  return {
    name: "tutor.delta",
    seq,
    turnId: "turn-1",
    ts: NOW,
    payload: { text: `t${String(seq)}` },
  };
}

function isState(value: "idle" | "reconnecting" | "failed"): boolean {
  return actor.getSnapshot().matches(value);
}

function failStream(): void {
  latest().handlers.onError();
}

/** Drives the stream through every retry delay until the machine reaches failed. */
function exhaustRetries(): void {
  for (const delay of RETRY_DELAYS_MS) {
    failStream();
    vi.advanceTimersByTime(delay);
  }
  failStream();
}

beforeEach(() => {
  vi.useFakeTimers();
  transport = createTransport();
  actor = createSessionStreamActor(transport.open);
  actor.start();
});

afterEach(() => {
  actor.stop();
  vi.useRealTimers();
});

describe("sessionStreamMachine connection", () => {
  it("opens the url on CONNECT and reports open after STREAM_OPEN", () => {
    actor.send({ type: "CONNECT", url: URL_ONE });
    expect(actor.getSnapshot().matches({ streaming: "connecting" })).toBe(true);
    expect(latest().url).toBe(URL_ONE);

    latest().handlers.onOpen();
    expect(actor.getSnapshot().matches({ streaming: "open" })).toBe(true);
  });

  it("resumes from a persisted lastSeq when CONNECT carries one", () => {
    actor.send({ type: "CONNECT", url: URL_ONE, lastSeq: 7 });
    expect(latest().url).toBe(`${URL_ONE}?lastEventId=7`);
    latest().handlers.onOpen();

    const seen: number[] = [];
    actor.on("sessionEvent", (emitted) => {
      seen.push(emitted.event.seq);
    });
    for (const seq of [7, 8]) {
      latest().handlers.onEvent(deltaEvent(seq));
    }
    expect(seen).toEqual([8]);
  });

  it("emits fresh events and drops replayed seqs", () => {
    const seen: number[] = [];
    actor.on("sessionEvent", (emitted) => {
      seen.push(emitted.event.seq);
    });
    actor.send({ type: "CONNECT", url: URL_ONE });
    latest().handlers.onOpen();

    for (const seq of [1, 2, 2, 1, 3]) {
      latest().handlers.onEvent(deltaEvent(seq));
    }
    expect(seen).toEqual([1, 2, 3]);
  });

  it("resumes from the last seq after an error", () => {
    actor.send({ type: "CONNECT", url: URL_ONE });
    latest().handlers.onOpen();
    latest().handlers.onEvent(deltaEvent(4));

    failStream();
    expect(isState("reconnecting")).toBe(true);
    vi.advanceTimersByTime(500);

    expect(actor.getSnapshot().matches({ streaming: "connecting" })).toBe(true);
    expect(latest().url).toBe(`${URL_ONE}?lastEventId=4`);
  });
});

describe("sessionStreamMachine retries", () => {
  it("waits 500 ms, 1 s, 2 s, 4 s, 8 s between retries, then fails", () => {
    actor.send({ type: "CONNECT", url: URL_ONE });
    for (const delay of RETRY_DELAYS_MS) {
      failStream();
      expect(isState("reconnecting")).toBe(true);
      vi.advanceTimersByTime(delay - 1);
      expect(isState("reconnecting")).toBe(true);
      vi.advanceTimersByTime(1);
      expect(actor.getSnapshot().matches({ streaming: "connecting" })).toBe(true);
    }

    failStream();
    expect(isState("failed")).toBe(true);
  });

  it("resets the retry budget once the stream opens again", () => {
    actor.send({ type: "CONNECT", url: URL_ONE });
    for (let index = 0; index < 4; index += 1) {
      failStream();
      vi.advanceTimersByTime(8000);
    }

    latest().handlers.onOpen();
    failStream();
    vi.advanceTimersByTime(499);
    expect(isState("reconnecting")).toBe(true);
    vi.advanceTimersByTime(1);
    expect(actor.getSnapshot().matches({ streaming: "connecting" })).toBe(true);
  });

  it("starts a new stream with CONNECT from failed, without the old cursor", () => {
    actor.send({ type: "CONNECT", url: URL_ONE });
    latest().handlers.onEvent(deltaEvent(9));
    exhaustRetries();
    expect(isState("failed")).toBe(true);

    actor.send({ type: "CONNECT", url: URL_TWO });
    expect(latest().url).toBe(URL_TWO);
  });
});

describe("sessionStreamMachine disconnect", () => {
  it("closes the open stream and goes idle on DISCONNECT", () => {
    actor.send({ type: "CONNECT", url: URL_ONE });
    latest().handlers.onOpen();

    actor.send({ type: "DISCONNECT" });
    expect(isState("idle")).toBe(true);
    expect(latest().close).toHaveBeenCalledTimes(1);
  });

  it("cancels a pending retry on DISCONNECT", () => {
    actor.send({ type: "CONNECT", url: URL_ONE });
    failStream();
    actor.send({ type: "DISCONNECT" });

    vi.advanceTimersByTime(10_000);
    expect(isState("idle")).toBe(true);
    expect(transport.calls).toHaveLength(1);
  });
});
