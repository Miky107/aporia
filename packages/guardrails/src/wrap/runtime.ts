// guardedRuntime: wraps any streaming model runtime (structural port, no vendor types) with input and stream guards.
import type { Guard, GuardContext, GuardResult, StreamGuard, StreamGuardState } from "../types.js";

export interface StreamingRuntime<Req, Ev> {
  stream(req: Req, signal?: AbortSignal): AsyncIterable<Ev>;
}

/** Everything the wrapper needs to know about the concrete request/event shapes. */
export interface RuntimeAdapter<Req, Ev> {
  context(req: Req): GuardContext;
  /** Visible text carried by an event, if any. */
  textOf(ev: Ev): string | undefined;
  withText(ev: Ev, text: string): Ev;
  /** Builds a text event for held text released at the end. */
  textEvent(text: string): Ev;
  isTerminal(ev: Ev): boolean;
  /** Events replacing the response when a guard blocks (fallback text, error event, ...). */
  blocked(req: Req, result: GuardResult<unknown>): readonly Ev[];
}

export interface GuardedRuntimeOptions<Req> {
  readonly pre?: Guard<Req, Req>;
  readonly stream?: StreamGuard;
}

interface Session<Req, Ev> {
  readonly req: Req;
  readonly adapter: RuntimeAdapter<Req, Ev>;
  readonly state: StreamGuardState | undefined;
}

type Step<Ev> = { readonly events: readonly Ev[]; readonly result?: GuardResult<unknown> };

function onText<Req, Ev>(s: Session<Req, Ev>, ev: Ev, text: string): Step<Ev> {
  if (s.state === undefined) return { events: [ev] };
  const r = s.state.feed(text);
  if (r.verdict === "block") return { events: [], result: r };
  return { events: r.value.length > 0 ? [s.adapter.withText(ev, r.value)] : [] };
}

function onTerminal<Req, Ev>(s: Session<Req, Ev>, ev: Ev): Step<Ev> {
  if (s.state === undefined) return { events: [ev] };
  const r = s.state.end();
  if (r.verdict === "block") return { events: [], result: r };
  return { events: r.value.length > 0 ? [s.adapter.textEvent(r.value), ev] : [ev] };
}

function step<Req, Ev>(s: Session<Req, Ev>, ev: Ev): Step<Ev> {
  const text = s.adapter.textOf(ev);
  if (text !== undefined) return onText(s, ev, text);
  return s.adapter.isTerminal(ev) ? onTerminal(s, ev) : { events: [ev] };
}

interface Call<Req, Ev> {
  readonly inner: StreamingRuntime<Req, Ev>;
  readonly adapter: RuntimeAdapter<Req, Ev>;
  readonly options: GuardedRuntimeOptions<Req>;
}

async function* guardedStream<Req, Ev>(call: Call<Req, Ev>, req: Req, signal: AbortSignal | undefined): AsyncGenerator<Ev> {
  const { inner, adapter, options } = call;
  const ctx = adapter.context(req);
  const pre = options.pre?.check(req, ctx);
  if (pre?.verdict === "block") return yield* adapter.blocked(req, pre);
  const session: Session<Req, Ev> = { req, adapter, state: options.stream?.start(ctx) };
  const it = inner.stream(pre?.value ?? req, signal)[Symbol.asyncIterator]();
  try {
    for (let n = await it.next(); n.done !== true; n = await it.next()) {
      const out = step(session, n.value);
      yield* out.events;
      if (out.result !== undefined) return yield* adapter.blocked(req, out.result);
    }
  } finally {
    await it.return?.();
  }
}

export function guardedRuntime<Req, Ev>(
  inner: StreamingRuntime<Req, Ev>,
  adapter: RuntimeAdapter<Req, Ev>,
  options: GuardedRuntimeOptions<Req> = {},
): StreamingRuntime<Req, Ev> {
  return { stream: (req, signal) => guardedStream({ inner, adapter, options }, req, signal) };
}
