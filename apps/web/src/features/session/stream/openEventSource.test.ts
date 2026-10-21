import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NOW } from "../../../test/fixtures";
import type { SessionEvent } from "../contracts";
import { openEventSource } from "./openEventSource";

type Listener = (message: MessageEvent) => void;

/** Minimal EventSource double: records listeners and lets tests dispatch messages. */
class FakeEventSource {
  static readonly instances: FakeEventSource[] = [];
  readonly url: string;
  readonly init: EventSourceInit | undefined;
  readonly listeners = new Map<string, Listener>();
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;

  constructor(url: string, init?: EventSourceInit) {
    this.url = url;
    this.init = init;
    FakeEventSource.instances.push(this);
  }

  addEventListener(name: string, listener: Listener): void {
    this.listeners.set(name, listener);
  }

  close(): void {
    this.closed = true;
  }

  dispatch(name: string, data: string): void {
    this.listeners.get(name)?.(new MessageEvent(name, { data }));
  }
}

const URL_ONE = "/api/v1/sessions/s-1/events";

function lastSource(): FakeEventSource {
  const source = FakeEventSource.instances.at(-1);
  if (source === undefined) {
    throw new Error("no EventSource was opened");
  }
  return source;
}

function spyHandlers(): {
  readonly onOpen: ReturnType<typeof vi.fn<() => void>>;
  readonly onEvent: ReturnType<typeof vi.fn<(event: SessionEvent) => void>>;
  readonly onError: ReturnType<typeof vi.fn<() => void>>;
} {
  return {
    onOpen: vi.fn<() => void>(),
    onEvent: vi.fn<(event: SessionEvent) => void>(),
    onError: vi.fn<() => void>(),
  };
}

beforeEach(() => {
  FakeEventSource.instances.splice(0);
  vi.stubGlobal("EventSource", FakeEventSource);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("openEventSource lifecycle", () => {
  it("opens an EventSource on the url and closes it through the handle", () => {
    const handle = openEventSource(URL_ONE, spyHandlers());
    expect(lastSource().url).toBe(URL_ONE);
    expect(lastSource().init).toEqual({ withCredentials: true });
    handle.close();
    expect(lastSource().closed).toBe(true);
  });

  it("reports open and error, and closes the source on error", () => {
    const handlers = spyHandlers();
    openEventSource(URL_ONE, handlers);
    lastSource().onopen?.();
    expect(handlers.onOpen).toHaveBeenCalledTimes(1);

    lastSource().onerror?.();
    expect(lastSource().closed).toBe(true);
    expect(handlers.onError).toHaveBeenCalledTimes(1);
  });
});

describe("openEventSource messages", () => {
  it("parses valid messages and drops malformed ones", () => {
    const handlers = spyHandlers();
    openEventSource(URL_ONE, handlers);
    const valid = JSON.stringify({
      schemaVersion: "1",
      seq: 1,
      turnId: "t",
      ts: NOW,
      text: "Hola",
    });
    lastSource().dispatch("tutor.delta", valid);
    lastSource().dispatch("tutor.delta", "not json");

    expect(handlers.onEvent).toHaveBeenCalledTimes(1);
    expect(handlers.onEvent.mock.calls[0]?.[0]).toMatchObject({
      name: "tutor.delta",
      seq: 1,
      payload: { text: "Hola" },
    });
  });

  it("registers a listener for every known event name", () => {
    openEventSource(URL_ONE, spyHandlers());
    expect([...lastSource().listeners.keys()]).toContain("moment.created");
    expect([...lastSource().listeners.keys()]).toContain("tutor.delta");
  });
});
