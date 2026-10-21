import { assertEvent, assign, createActor, emit, fromCallback, setup } from "xstate";
import type { Actor } from "xstate";

import type { SessionEvent } from "../contracts";
import { MAX_RECONNECT_ATTEMPTS, reconnectDelayMs } from "../stream/backoff";
import { isNewerThan, withResumeCursor } from "../stream/cursor";
import type { StreamHandlers, StreamOpener } from "../stream/streamPort";

export interface SessionStreamContext {
  /** SSE URL returned by POST /threads/{threadId}/sessions. */
  readonly url: string;
  /** Highest seq already emitted; drives dedupe and the resume cursor. */
  readonly lastSeq: number | null;
  /** Failed attempts since the last successful open. */
  readonly attempt: number;
  /** Transport port, taken from the machine input. */
  readonly open: StreamOpener;
}

export interface SessionStreamMachineInput {
  readonly open: StreamOpener;
}

export type SessionStreamInput =
  | { readonly type: "CONNECT"; readonly url: string; readonly lastSeq?: number | null }
  | { readonly type: "DISCONNECT" }
  | { readonly type: "STREAM_OPEN" }
  | { readonly type: "STREAM_ERROR" }
  | { readonly type: "STREAM_EVENT"; readonly event: SessionEvent };

export interface SessionEmitted {
  readonly type: "sessionEvent";
  readonly event: SessionEvent;
}

export type SessionStatus = "idle" | "connecting" | "open" | "reconnecting" | "failed";

function streamHandlers(sendBack: (event: SessionStreamInput) => void): StreamHandlers {
  return {
    onOpen: () => {
      sendBack({ type: "STREAM_OPEN" });
    },
    onEvent: (event) => {
      sendBack({ type: "STREAM_EVENT", event });
    },
    onError: () => {
      sendBack({ type: "STREAM_ERROR" });
    },
  };
}

/**
 * Session stream state machine. The transport is injected through the machine input,
 * so tests can drive the stream without a real EventSource.
 *
 * idle -> streaming.connecting -> streaming.open -> (error) reconnecting -> streaming...
 * Retries past MAX_RECONNECT_ATTEMPTS go to failed. Fresh events are emitted as
 * "sessionEvent"; events with seq <= lastSeq are dropped.
 */
export const sessionStreamMachine = setup({
  types: {
    context: {} as SessionStreamContext,
    events: {} as SessionStreamInput,
    emitted: {} as SessionEmitted,
    input: {} as SessionStreamMachineInput,
  },
  actors: {
    openStream: fromCallback<SessionStreamInput, { url: string; open: StreamOpener }>(
      ({ input, sendBack }) => {
        const handle = input.open(input.url, streamHandlers(sendBack));
        return () => {
          handle.close();
        };
      },
    ),
  },
  guards: {
    isFreshEvent: ({ context, event }) => {
      assertEvent(event, "STREAM_EVENT");
      return isNewerThan(context.lastSeq, event.event.seq);
    },
    canRetry: ({ context }) => context.attempt < MAX_RECONNECT_ATTEMPTS,
  },
  delays: {
    retryDelay: ({ context }) => reconnectDelayMs(context.attempt),
  },
  actions: {
    setUrl: assign(({ event }) => {
      assertEvent(event, "CONNECT");
      return { url: event.url, lastSeq: event.lastSeq ?? null, attempt: 0 };
    }),
    recordEvent: assign(({ event }) => {
      assertEvent(event, "STREAM_EVENT");
      return { lastSeq: event.event.seq };
    }),
    countAttempt: assign(({ context }) => ({ attempt: context.attempt + 1 })),
    resetAttempts: assign({ attempt: 0 }),
    emitSession: emit(({ event }) => {
      assertEvent(event, "STREAM_EVENT");
      return { type: "sessionEvent" as const, event: event.event };
    }),
  },
}).createMachine({
  id: "sessionStream",
  context: ({ input }) => ({ url: "", lastSeq: null, attempt: 0, open: input.open }),
  initial: "idle",
  states: {
    idle: {
      on: { CONNECT: { target: "streaming", actions: "setUrl" } },
    },
    streaming: {
      initial: "connecting",
      invoke: {
        src: "openStream",
        input: ({ context }) => ({
          url: withResumeCursor(context.url, context.lastSeq),
          open: context.open,
        }),
      },
      on: {
        STREAM_EVENT: { guard: "isFreshEvent", actions: ["recordEvent", "emitSession"] },
        STREAM_ERROR: [
          { guard: "canRetry", target: "reconnecting", actions: "countAttempt" },
          { target: "failed" },
        ],
        DISCONNECT: { target: "idle" },
      },
      states: {
        connecting: {
          on: { STREAM_OPEN: { target: "open" } },
        },
        open: {
          entry: "resetAttempts",
        },
      },
    },
    reconnecting: {
      after: { retryDelay: { target: "streaming" } },
      on: { DISCONNECT: { target: "idle" } },
    },
    failed: {
      on: { CONNECT: { target: "streaming", actions: "setUrl" } },
    },
  },
});

export type SessionStreamActor = Actor<typeof sessionStreamMachine>;
export type SessionSnapshot = ReturnType<SessionStreamActor["getSnapshot"]>;

/** Creates an unstarted stream actor bound to the given transport. */
export function createSessionStreamActor(open: StreamOpener): SessionStreamActor {
  return createActor(sessionStreamMachine, { input: { open } });
}
