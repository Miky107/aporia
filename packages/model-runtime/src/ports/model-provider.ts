import type { ProviderEvent } from "../domain/events.js";
import type { ProviderId } from "../domain/ids.js";
import type { ModelRequest } from "../domain/request.js";

export interface ModelProvider {
  readonly id: ProviderId;
  readonly adapter: { readonly kind: "aisdk" | "native" | "scripted" | "replay"; readonly version: string };
  /** Never throws: failures are `error` events. The last event is `finish` or `error`. */
  stream(req: ModelRequest, signal: AbortSignal): AsyncIterable<ProviderEvent>;
}
