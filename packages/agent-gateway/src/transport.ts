import type { AgentEvent, PromptOptions, Transport } from "./ports";

export interface TransportTimeouts {
  /** Limit for each handshake request (initialize, session/new). */
  readonly handshakeMs: number;
  /** Limit for one prompt, from start to terminal event. */
  readonly promptMs: number;
  /** Time an agent gets to acknowledge a cancel before the process is killed. */
  readonly cancelGraceMs: number;
}

/** Internal seam between the gateway and the ACP and headless adapters. */
export interface TransportSession {
  readonly transport: Transport;
  /** Yields events for one prompt. Runtime failures become `error` events; they are not thrown. */
  prompt(text: string, options?: PromptOptions): AsyncIterable<AgentEvent>;
  cancel(): Promise<void>;
  close(): Promise<void>;
}
