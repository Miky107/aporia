import type { ProviderEvent } from "../domain/events.js";
import { runtimeError, type RuntimeError } from "../domain/errors.js";
import type { ModelRequest } from "../domain/request.js";
import type { Usage } from "../domain/usage.js";
import type { Clock } from "../ports/clock.js";
import type { ModelProvider } from "../ports/model-provider.js";

export type ScriptStep = ProviderEvent | { readonly type: "delay"; readonly ms: number } | { readonly type: "hang" };
export type AttemptScript = readonly ScriptStep[];

export interface ScriptedProvider extends ModelProvider {
  readonly requests: readonly ModelRequest[];
  readonly calls: number;
}

export interface ScriptedOptions {
  readonly id?: string;
  readonly clock: Clock;
  /** One script per call, or a function of the call index and request. */
  readonly script: readonly AttemptScript[] | ((call: number, req: ModelRequest) => AttemptScript);
}

export const usage = (input: number, output: number, cacheRead = 0): Usage => ({
  input: { noCache: input, cacheRead, cacheWrite: 0 },
  output: { visible: output, reasoning: 0 },
});

/** Splits `text` into fragments of at most `size` characters (1 reproduces byte-by-byte streaming). */
export function fragments(text: string, size: number): readonly string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

export const textAttempt = (parts: readonly string[], u: Usage = usage(10, 5)): AttemptScript => [
  { type: "start", modelVersion: "scripted-1" },
  ...parts.map((text): ScriptStep => ({ type: "text-delta", text })),
  { type: "usage", usage: u },
  { type: "finish", reason: "stop" },
];

export const jsonAttempt = (json: string, size = 7, u: Usage = usage(10, 5)): AttemptScript => [
  { type: "start", modelVersion: "scripted-1" },
  ...fragments(json, size).map((text): ScriptStep => ({ type: "json-delta", text })),
  { type: "usage", usage: u },
  { type: "finish", reason: "stop" },
];

export const failAttempt = (error: RuntimeError, u?: Usage): AttemptScript => [
  ...(u ? [{ type: "usage", usage: u } as const] : []),
  { type: "error", error },
];

export const errorOf = (kind: RuntimeError["kind"], extras?: { retryAfterMs?: number }): RuntimeError =>
  runtimeError(kind, `scripted ${kind}`, extras);

const abortWait = (signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    signal.addEventListener("abort", () => { resolve(); }, { once: true });
  });

async function* play(steps: AttemptScript, clock: Clock, signal: AbortSignal): AsyncGenerator<ProviderEvent> {
  for (const step of steps) {
    if (step.type === "delay") {
      if ((await clock.sleep(step.ms, signal)) === "aborted") break;
    } else if (step.type === "hang") {
      await abortWait(signal);
      break;
    } else {
      yield step;
    }
  }
  if (signal.aborted) yield { type: "finish", reason: "aborted" };
}

/** Deterministic provider driven by per-call scripts: deltas, reasoning, usage, typed errors, delays, hangs. */
export function createScriptedProvider(o: ScriptedOptions): ScriptedProvider {
  const requests: ModelRequest[] = [];
  let calls = 0;
  return {
    id: o.id ?? "scripted",
    adapter: { kind: "scripted", version: "1" },
    get requests() {
      return requests;
    },
    get calls() {
      return calls;
    },
    stream: (req, signal) => {
      const call = calls++;
      requests.push(req);
      const steps = typeof o.script === "function" ? o.script(call, req) : o.script[call];
      return play(steps ?? failAttempt(errorOf("server")), o.clock, signal);
    },
  };
}
