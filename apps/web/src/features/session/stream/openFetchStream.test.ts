import { afterEach, describe, expect, it, vi } from "vitest";

import { NOW } from "../../../test/fixtures";
import { setApiRuntime } from "../api/apiRuntime";
import { openFetchStream, parseSseBlock, splitSseBlocks } from "./openFetchStream";

afterEach(() => {
  setApiRuntime(null);
  vi.unstubAllGlobals();
});

describe("SSE parsing", () => {
  it("reads the event name and joins data lines, and skips comments", () => {
    expect(parseSseBlock('event: tutor.delta\ndata: {"a":1}')).toEqual({
      event: "tutor.delta",
      data: '{"a":1}',
    });
    expect(parseSseBlock("data: one\ndata: two")).toEqual({ event: "message", data: "one\ntwo" });
    expect(parseSseBlock(": keep-alive")).toBeNull();
  });

  it("keeps an unfinished block for the next chunk", () => {
    expect(splitSseBlocks("data: a\n\ndata: b")).toEqual({ blocks: ["data: a"], rest: "data: b" });
    expect(splitSseBlocks("data: a\r\n\r\n")).toEqual({ blocks: ["data: a"], rest: "" });
  });
});

describe("openFetchStream", () => {
  it("reads the stream with the bearer header and delivers parsed events", async () => {
    setApiRuntime({ apiBaseUrl: "http://127.0.0.1:1", token: "tok" });
    const payload = JSON.stringify({
      schemaVersion: "1",
      seq: 1,
      turnId: "t1",
      ts: NOW,
      text: "Hola",
    });
    const body = new Response(`event: tutor.delta\ndata: ${payload}\n\n`).body;
    const fetchMock = vi.fn(() => Promise.resolve(new Response(body, { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);
    const onEvent = vi.fn();
    const onError = vi.fn();
    const handle = openFetchStream("http://127.0.0.1:1/v1/sessions/s/stream", {
      onOpen: vi.fn(),
      onEvent,
      onError,
    });
    await vi.waitFor(() => {
      expect(onEvent).toHaveBeenCalled();
    });
    const init = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init[1].headers).get("authorization")).toBe("Bearer tok");
    expect(onEvent.mock.calls[0]?.[0]).toMatchObject({
      name: "tutor.delta",
      payload: { text: "Hola" },
    });
    handle.close();
  });
});
