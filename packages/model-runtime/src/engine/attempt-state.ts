import type { RuntimeError } from "../domain/errors.js";
import type { ProviderEvent, RuntimeEvent } from "../domain/events.js";
import type { JsonPointerPattern } from "../domain/json.js";
import { ZERO_USAGE, type Usage } from "../domain/usage.js";
import { createIncrementalJson, type ClosedValue, type IncrementalJson } from "../output/incremental-json.js";
import type { ReplayEvent } from "../ports/stores.js";

type Finish = Extract<ProviderEvent, { type: "finish" }>["reason"];
export type VisibleEvent = Extract<RuntimeEvent<never>, { type: "text" | "partial" }>;

export interface AttemptState {
  readonly chunks: string[];
  readonly replay: ReplayEvent[];
  readonly parser: IncrementalJson | undefined;
  usage: Usage;
  reportedCostMicroUsd: number | undefined;
  committed: boolean;
  firstTokenMs: number | undefined;
  modelVersion: string | undefined;
  finish: Finish | undefined;
  error: RuntimeError | undefined;
}


export const newAttemptState = (streamPaths: readonly JsonPointerPattern[] | undefined): AttemptState => ({
  chunks: [],
  replay: [],
  parser: streamPaths ? createIncrementalJson(streamPaths) : undefined,
  usage: ZERO_USAGE,
  reportedCostMicroUsd: undefined,
  committed: false,
  firstTokenMs: undefined,
  modelVersion: undefined,
  finish: undefined,
  error: undefined,
});

export interface EventConfig {
  readonly now: () => number;
  readonly startedAt: number;
  readonly validatePartial: (c: ClosedValue) => boolean;
}

type Handler = (s: AttemptState, ev: ProviderEvent, c: EventConfig) => readonly RuntimeEvent<never>[];

function commit(s: AttemptState, c: EventConfig, events: readonly VisibleEvent[]): readonly VisibleEvent[] {
  if (events.length === 0) return events;
  s.committed = true;
  s.firstTokenMs ??= c.now() - c.startedAt;
  for (const e of events) s.replay.push(e);
  return events;
}

/** Structured mode: fragments feed the incremental parser; only closed, valid subtrees become visible. */
function jsonFragment(s: AttemptState, text: string, c: EventConfig): readonly VisibleEvent[] {
  s.chunks.push(text);
  const closed = s.parser?.push(text) ?? [];
  return commit(s, c, closed.filter(c.validatePartial).map((v): VisibleEvent => ({ type: "partial", pointer: v.pointer, value: v.value })));
}

function textFragment(s: AttemptState, text: string, c: EventConfig): readonly VisibleEvent[] {
  s.chunks.push(text);
  return text === "" ? [] : commit(s, c, [{ type: "text", text }]);
}

const fragment = (s: AttemptState, text: string, c: EventConfig): readonly VisibleEvent[] =>
  s.parser ? jsonFragment(s, text, c) : textFragment(s, text, c);

/** Declarative event table; `reasoning-delta` only counts as liveness (the pull already reset the stall timer). */
const HANDLERS: Readonly<Record<ProviderEvent["type"], Handler>> = {
  start: (s, ev) => {
    if (ev.type === "start") s.modelVersion = ev.modelVersion;
    return [];
  },
  "text-delta": (s, ev, c) => (ev.type === "text-delta" ? fragment(s, ev.text, c) : []),
  "json-delta": (s, ev, c) => (ev.type === "json-delta" && s.parser ? fragment(s, ev.text, c) : []),
  "reasoning-delta": () => [],
  usage: (s, ev) => {
    if (ev.type === "usage") {
      s.usage = ev.usage;
      s.reportedCostMicroUsd = ev.reportedCostMicroUsd;
    }
    return [];
  },
  finish: (s, ev) => {
    if (ev.type === "finish") s.finish = ev.reason;
    return [];
  },
  error: (s, ev) => {
    if (ev.type === "error") s.error = ev.error;
    return [];
  },
};

export const applyEvent = (s: AttemptState, ev: ProviderEvent, c: EventConfig): readonly RuntimeEvent<never>[] =>
  HANDLERS[ev.type](s, ev, c);
