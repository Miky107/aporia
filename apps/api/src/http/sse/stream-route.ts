import type { Context } from "hono";
import { streamSSE, type SSEStreamingApi } from "hono/streaming";
import { z } from "zod";
import type { SessionService } from "../../application/session-service.js";
import type { SessionStreams } from "../../ports/session-stream.js";
import type { Clock } from "../../ports/runtime.js";
import { requirePrincipal } from "../access.js";
import type { AppEnv } from "../env.js";
import { HttpProblem } from "../problem.js";
import { parseWith } from "../validation.js";
import { encodeEventFrame, encodeOpenFrame, encodeTickFrame, parseLastEventId } from "./encode.js";
import type { StreamSlots } from "./stream-slots.js";

export interface SessionStreamDeps {
  readonly streams: SessionStreams;
  readonly sessions: SessionService;
  readonly slots: StreamSlots;
  readonly clock: Clock;
  readonly heartbeatMs: number;
}

const paramsSchema = z.object({ sessionId: z.string().min(1) });

const TOO_MANY_STREAMS = {
  status: 429,
  code: "too-many-streams",
  title: "Too many open streams",
} as const;

/**
 * Writes the open frame first so headers flush immediately, then awaits every write: when the client reads slowly the loop stops pulling, so memory stays flat and no event is
 * dropped. The loop ends when the client disconnects (abort) or the server closes the stream.
 */
async function pump(
  stream: SSEStreamingApi,
  deps: SessionStreamDeps,
  sessionId: string,
  afterSeq: number,
): Promise<void> {
  const controller = new AbortController();
  stream.onAbort(() => {
    controller.abort();
  });
  await stream.write(encodeOpenFrame());
  const items = deps.streams.subscribe(sessionId, afterSeq, {
    signal: controller.signal,
    idleMs: deps.heartbeatMs,
  });
  for await (const item of items) {
    await stream.write(
      item.kind === "event"
        ? encodeEventFrame(item.event)
        : encodeTickFrame(item.lastSeq, deps.clock.now()),
    );
  }
}

/** GET /v1/sessions/{sessionId}/stream. Ownership and the per-learner stream cap are checked before any byte is sent. */
export function sessionStreamHandler(
  deps: SessionStreamDeps,
): (c: Context<AppEnv>) => Promise<Response> {
  return async (c) => {
    const { sessionId } = parseWith(paramsSchema, c.req.param(), "path");
    const { userId } = requirePrincipal(c);
    const session = await deps.sessions.requireOwned(userId, sessionId);
    const release = deps.slots.acquire(userId);
    if (release === undefined)
      throw new HttpProblem(TOO_MANY_STREAMS, "Close another stream before opening a new one", [], {
        "retry-after": "1",
      });
    const afterSeq = parseLastEventId(c.req.header("last-event-id"));
    return streamSSE(c, (stream) => pump(stream, deps, session.id, afterSeq).finally(release));
  };
}
