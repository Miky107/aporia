import { withApiAuth } from "../api/apiRuntime";
import { parseSessionMessage } from "./parseMessage";
import type { StreamHandlers, StreamOpener } from "./streamPort";

interface SseMessage {
  readonly event: string;
  readonly data: string;
}

/** One SSE block (lines up to a blank line) as event name and joined data; null for comments and empty blocks. */
export function parseSseBlock(block: string): SseMessage | null {
  let event = "message";
  const data: string[] = [];
  for (const line of block.split(/\r?\n/u)) {
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const field = line.slice(0, colon);
    const value = line.slice(colon + 1).replace(/^ /u, "");
    if (field === "event") event = value;
    if (field === "data") data.push(value);
  }
  return data.length === 0 ? null : { event, data: data.join("\n") };
}

/** Splits buffered text into complete blocks and the unfinished rest. */
export function splitSseBlocks(buffer: string): {
  readonly blocks: string[];
  readonly rest: string;
} {
  const parts = buffer.replace(/\r\n/gu, "\n").split("\n\n");
  const rest = parts.pop() ?? "";
  return { blocks: parts, rest };
}

function deliver(block: string, handlers: StreamHandlers): void {
  const message = parseSseBlock(block);
  if (message === null) return;
  const event = parseSessionMessage(message.event, message.data);
  if (event !== undefined) handlers.onEvent(event);
}

async function pump(response: Response, handlers: StreamHandlers): Promise<void> {
  if (!response.ok || response.body === null) throw new Error("stream refused");
  handlers.onOpen();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw new Error("stream ended");
    const split = splitSseBlocks(buffer + value);
    buffer = split.rest;
    for (const block of split.blocks) deliver(block, handlers);
  }
}

/**
 * Desktop adapter: EventSource cannot send the loopback bearer, and the token must never ride in a URL, so the stream
 * is read with fetch. Like the EventSource adapter it does not retry; the state machine owns reconnects.
 */
export const openFetchStream: StreamOpener = (url, handlers) => {
  const controller = new AbortController();
  const init = withApiAuth({ headers: { accept: "text/event-stream" }, signal: controller.signal });
  fetch(url, init)
    .then((response) => pump(response, handlers))
    .catch(() => {
      if (!controller.signal.aborted) handlers.onError();
    });
  return {
    close: () => {
      controller.abort();
    },
  };
};
