import type { Context } from "hono";
import { streamSSE, type SSEStreamingApi } from "hono/streaming";
import { clearInterval, setInterval } from "node:timers";
import type { SessionService } from "../../application/session-service.js";
import type { AppEnv } from "../env.js";
import { sessionParamsSchema } from "../schemas/common.js";
import { parseWith } from "../validation.js";
import { encodeSseFrame, HEARTBEAT_FRAME } from "./encode.js";
import type { StreamHub } from "./hub.js";

export interface SessionStreamDeps {
  readonly hub: StreamHub;
  readonly sessions: SessionService;
  readonly heartbeatMs: number;
}

/** Parses Last-Event-ID. A missing or malformed value replays from the start of the buffer (0). */
export function parseLastEventId(raw: string | undefined): number {
  const trimmed = raw?.trim() ?? "";
  return /^\d+$/u.test(trimmed) ? Number(trimmed) : 0;
}

/** Chains writes so frames leave in the order they were produced, even under synchronous bursts. */
function createFrameWriter(stream: SSEStreamingApi): (frame: string) => void {
  let queue: Promise<unknown> = Promise.resolve();
  return (frame) => {
    queue = queue.then(() => stream.write(frame)).catch(() => undefined);
  };
}

/** Keeps the response open until the client aborts. Hono aborts the stream when the request signal fires. */
async function holdStream(
  stream: SSEStreamingApi,
  deps: SessionStreamDeps,
  sessionId: string,
  lastEventId: number,
): Promise<void> {
  const writeFrame = createFrameWriter(stream);
  const detach = deps.hub.attach(sessionId, lastEventId, (event) => {
    writeFrame(encodeSseFrame(event));
  });
  const heartbeat = setInterval(() => {
    writeFrame(HEARTBEAT_FRAME);
  }, deps.heartbeatMs);
  heartbeat.unref();
  await new Promise<void>((resolve) => {
    stream.onAbort(() => {
      clearInterval(heartbeat);
      detach();
      resolve();
    });
  });
}

/** GET /v1/sessions/:sessionId/stream. Ownership is checked before any byte is streamed. */
export function sessionStreamHandler(deps: SessionStreamDeps): (c: Context<AppEnv>) => Promise<Response> {
  return async (c) => {
    const { sessionId } = parseWith(sessionParamsSchema, c.req.param(), "path");
    const session = await deps.sessions.requireOwned(c.get("userId"), sessionId);
    const lastEventId = parseLastEventId(c.req.header("last-event-id"));
    return streamSSE(c, (stream) => holdStream(stream, deps, session.id, lastEventId));
  };
}
