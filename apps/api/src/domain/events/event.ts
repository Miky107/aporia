import type { JsonRecord } from "../json.js";

export const SCHEMA_VERSION = "1";

/** An event before the log assigns its per-session sequence number. */
export interface SessionEventDraft {
  readonly sessionId: string;
  readonly turnId: string;
  readonly type: string;
  readonly ts: Date;
  readonly body: JsonRecord;
}

export interface SessionEvent extends SessionEventDraft {
  readonly seq: number;
}
