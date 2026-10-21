import type { ProviderEvent } from "../domain/events.js";
import type { ProviderId } from "../domain/ids.js";
import type { ModelRequest } from "../domain/request.js";

/** Per-call facts a provider may need beyond the request. Providers that do not use them ignore the scope. */
export interface StreamScope {
  /** The conversation (tutor session) the call belongs to. Agent backends keep one live session per thread. */
  readonly sessionId: string;
}

export interface ModelProvider {
  readonly id: ProviderId;
  readonly adapter: {
    readonly kind: "aisdk" | "native" | "scripted" | "replay" | "agent";
    readonly version: string;
  };
  /** Never throws: failures are `error` events. The last event is `finish` or `error`. */
  stream(req: ModelRequest, signal: AbortSignal, scope?: StreamScope): AsyncIterable<ProviderEvent>;
}
