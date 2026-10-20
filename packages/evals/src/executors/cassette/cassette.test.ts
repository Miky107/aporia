import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { offlineMeta, type ExecMeta, type ExecOutcome } from "../../domain/exec";
import type { TaskExecutor, TaskInput } from "../../runners/l1/task-executor";
import { cassettePath, readCassette } from "./io";
import { cassetteKey, canonical } from "./key";
import { createRecordingExecutor, isRecording, toCassette } from "./record";
import { metaForCassette, scrub, scrubString, REDACTED } from "./redact";
import { createReplayExecutor } from "./replay";

const SIGNAL = new AbortController().signal;

const taskOf = (over: Partial<TaskInput> = {}): TaskInput => ({
  caseId: "plan.turn/greet",
  task: "plan.turn",
  input: { utterance: "hello", n: 1 },
  context: { lang: "en" },
  ...over,
});

const META: ExecMeta = {
  providerProfile: "local",
  modelId: "m1",
  promptVersion: 3,
  templateHash: "abc",
  structuredTier: "forced-tool",
  repaired: true,
  usage: { inputTokens: 11, outputTokens: 7 },
  costMicroUsd: 42,
  latencyMs: 123,
  ttftMs: 50,
  source: "runtime",
};

const OUTCOME: ExecOutcome = { output: { say: "hello", move: "elicit" }, meta: META };

function liveExecutor(outcome: ExecOutcome = OUTCOME): TaskExecutor & { readonly calls: () => number } {
  const execute = vi.fn((): Promise<ExecOutcome> => Promise.resolve(outcome));
  return { name: "live", execute, calls: () => execute.mock.calls.length };
}

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "cassette-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("redaction", () => {
  it("scrubs provider keys, bearer tokens and key=value secrets", () => {
    const text = "key sk-abcdefghijklmnop1234 and Bearer abcdef0123456789xyz and api_key=supersecret99 AIzaSyA1234567890abcdefghij";
    const out = scrubString(text);
    expect(out).not.toMatch(/sk-abcdef|abcdef0123456789xyz|supersecret99|AIzaSy/);
    expect(out).toContain(REDACTED);
  });

  it("keeps ordinary text untouched", () => {
    expect(scrubString("the Riemann sum grows")).toBe("the Riemann sum grows");
  });

  it("scrubs deeply through arrays and objects and keeps non-strings", () => {
    const out = scrub({ a: ["Bearer abcdefghijklmnop"], b: { c: 5, d: null, e: true } });
    expect(out).toEqual({ a: [REDACTED], b: { c: 5, d: null, e: true } });
  });

  it("no secret-looking string survives (property)", () => {
    const body = fc.stringMatching(/^[A-Za-z0-9_-]{16,40}$/);
    const secret = fc.oneof(body.map((s) => `sk-${s}`), body.map((s) => `Bearer ${s}`), body.map((s) => `token=${s}`));
    fc.assert(
      fc.property(fc.string(), secret, fc.string(), (pre, sec, post) => {
        const out = scrubString(`${pre} ${sec} ${post}`);
        expect(out).not.toContain(sec);
        expect(out).toContain(REDACTED);
      }),
    );
  });

  it("meta allowlist drops source and unknown fields", () => {
    const polluted = { ...META, apiKey: "sk-abcdefghijklmnop1234", extra: 1 } as ExecMeta;
    const meta = metaForCassette(polluted);
    expect(Object.keys(meta).sort()).toEqual(
      ["costMicroUsd", "latencyMs", "modelId", "promptVersion", "providerProfile", "repaired", "structuredTier", "templateHash", "ttftMs", "usage"],
    );
    expect(meta.usage).toEqual({ inputTokens: 11, outputTokens: 7 });
  });

  it("a cassette never carries secrets from the output", () => {
    const cassette = toCassette(taskOf(), { output: { say: "use sk-abcdefghijklmnop1234" }, meta: META });
    expect(JSON.stringify(cassette)).not.toContain("sk-abcdef");
  });
});

describe("key", () => {
  it("is deterministic and independent of object key order", () => {
    const a = taskOf({ input: { x: 1, y: { p: 1, q: 2 } } });
    const b = taskOf({ input: { y: { q: 2, p: 1 }, x: 1 } });
    expect(cassetteKey(a)).toBe(cassetteKey(b));
    expect(cassetteKey(a)).toBe(cassetteKey(a));
    expect(cassetteKey(a)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("differs when task, input or context differ", () => {
    const base = cassetteKey(taskOf());
    expect(cassetteKey(taskOf({ input: { utterance: "adios" } }))).not.toBe(base);
    expect(cassetteKey(taskOf({ context: { lang: "es" } }))).not.toBe(base);
    expect(cassetteKey(taskOf({ task: "explain.mechanism" }))).not.toBe(base);
  });

  it("ignores the case id", () => {
    expect(cassetteKey(taskOf({ caseId: "plan.turn/other" }))).toBe(cassetteKey(taskOf()));
  });

  it("canonical sorts keys and maps undefined to null", () => {
    expect(canonical({ b: 1, a: [undefined, "x"] })).toBe('{"a":[null,"x"],"b":1}');
  });

  it("different string inputs give different keys (property)", () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (a, b) => {
        fc.pre(a !== b);
        expect(cassetteKey(taskOf({ input: { v: a } }))).not.toBe(cassetteKey(taskOf({ input: { v: b } })));
      }),
    );
  });
});

describe("record and replay", () => {
  it("lays cassettes out as <root>/<task>/<caseId>.json", async () => {
    await createRecordingExecutor(liveExecutor(), root).execute(taskOf(), SIGNAL);
    const path = join(root, "plan.turn", "greet.json");
    expect(cassettePath(root, "plan.turn/greet")).toBe(join(root, "plan.turn/greet.json"));
    const file = JSON.parse(await readFile(path, "utf8")) as { task: string; caseId: string; version: number };
    expect(file).toMatchObject({ version: 1, task: "plan.turn", caseId: "plan.turn/greet" });
  });

  it("replays the recorded outcome with source replay and no live call", async () => {
    const live = liveExecutor();
    const recorded = await createRecordingExecutor(live, root).execute(taskOf(), SIGNAL);
    expect(recorded).toEqual(OUTCOME);
    const replay = createReplayExecutor(root);
    const first = await replay.execute(taskOf(), SIGNAL);
    const second = await replay.execute(taskOf(), SIGNAL);
    expect(first.output).toEqual(OUTCOME.output);
    expect(first.meta).toEqual({ ...META, source: "replay" });
    expect(second).toEqual(first);
    expect(live.calls()).toBe(1);
  });

  it("a missing cassette is an explicit cassette_missing failure and never calls a live executor", async () => {
    const live = liveExecutor();
    const outcome = await createReplayExecutor(root).execute(taskOf(), SIGNAL);
    expect(outcome.output).toMatchObject({ error: { kind: "cassette_missing" } });
    expect(outcome.meta).toEqual({ ...offlineMeta("replay", "replay"), modelId: "replay" });
    expect(live.calls()).toBe(0);
  });

  it("a cassette recorded for a different input is cassette_stale", async () => {
    await createRecordingExecutor(liveExecutor(), root).execute(taskOf(), SIGNAL);
    const outcome = await createReplayExecutor(root).execute(taskOf({ input: { utterance: "changed" } }), SIGNAL);
    expect(outcome.output).toMatchObject({ error: { kind: "cassette_stale" } });
  });

  it("a malformed cassette file is reported as a value, not a throw", async () => {
    await createRecordingExecutor(liveExecutor(), root).execute(taskOf(), SIGNAL);
    await writeFile(join(root, "plan.turn", "greet.json"), "{not json");
    const read = await readCassette(root, "plan.turn/greet");
    expect(read.ok).toBe(false);
    const outcome = await createReplayExecutor(root).execute(taskOf(), SIGNAL);
    expect(outcome.output).toMatchObject({ error: { kind: "cassette_missing" } });
  });

  it("recording names itself after the inner executor", () => {
    expect(createRecordingExecutor(liveExecutor(), root).name).toBe("record(live)");
    expect(createReplayExecutor(root).name).toBe("replay");
  });

  it("recording is opt-in via APORIA_EVALS_RECORD=1", () => {
    expect(isRecording({})).toBe(false);
    expect(isRecording({ APORIA_EVALS_RECORD: "0" })).toBe(false);
    expect(isRecording({ APORIA_EVALS_RECORD: "1" })).toBe(true);
  });
});
