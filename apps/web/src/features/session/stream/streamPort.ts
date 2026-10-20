import type { SessionEvent } from "../contracts";

/** Callbacks a stream adapter reports into. Messages are already parsed and typed. */
export interface StreamHandlers {
  readonly onOpen: () => void;
  readonly onEvent: (event: SessionEvent) => void;
  readonly onError: () => void;
}

export interface StreamHandle {
  close(): void;
}

/** Port: opens one SSE connection to `url`. The real adapter wraps EventSource. */
export type StreamOpener = (url: string, handlers: StreamHandlers) => StreamHandle;
