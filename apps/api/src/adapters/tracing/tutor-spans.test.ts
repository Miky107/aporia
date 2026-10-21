import type { TurnInput, Tutor, TutorDeps } from "@aporia/tutor";
import { describe, expect, it } from "vitest";
import type { SpanAttributes, SpanOptions, Tracer } from "../../ports/observability.js";
import { sessionHash, turnHash, turnTraceKey } from "../system/telemetry-keys.js";
import { tracedAssembler, tracedSafety, withTurnSpan } from "./tutor-spans.js";

interface Recorded {
  readonly name: string;
  readonly attributes: SpanAttributes;
  readonly options: SpanOptions | undefined;
  readonly attributesSet: Record<string, string | number>;
}

/** Records each span and the attributes its work sets, without any OpenTelemetry dependency. */
function recordingTracer(): { tracer: Tracer; spans: Recorded[] } {
  const spans: Recorded[] = [];
  const attributesSet: Record<string, string | number> = {};
  const record = (name: string, attributes: SpanAttributes, options?: SpanOptions): void => {
    spans.push({ name, attributes, options, attributesSet });
  };
  const handle = {
    setAttribute: (key: string, value: string | number) => {
      attributesSet[key] = value;
    },
  };
  const tracer: Tracer = {
    withSpan: (name, attributes, work, options) => {
      record(name, attributes, options);
      return work(handle);
    },
    withSpanSync: (name, attributes, work, options) => {
      record(name, attributes, options);
      return work(handle);
    },
  };
  return { tracer, spans };
}

const SESSION = "5f0c2a7e-1b7d-4c1e-9a55-2d9f8e7b6a10";
const TURN = "9b1e4d2c-7a3f-4e8b-8c21-0f6a5d4e3b29";
const INPUT = {
  sessionId: SESSION,
  threadId: "thread-1",
  turnId: TURN,
  utterance: {} as TurnInput["utterance"],
} as TurnInput;
const SIGNAL = new AbortController().signal;

describe("withTurnSpan", () => {
  it("wraps the turn in turn.run with hashed ids and the turn trace key", async () => {
    const { tracer, spans } = recordingTracer();
    const inner: Tutor = {
      runTurn: () => Promise.resolve({ status: "done" } as Awaited<ReturnType<Tutor["runTurn"]>>),
    };
    await withTurnSpan(inner, tracer).runTurn(INPUT, { emit: () => undefined }, SIGNAL);
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      name: "turn.run",
      attributes: {
        "aporia.session_hash": sessionHash(SESSION),
        "aporia.turn_hash": turnHash(TURN),
      },
      options: { traceKey: turnTraceKey(SESSION, TURN) },
    });
    expect(spans[0]?.attributesSet).toEqual({ "aporia.turn_status": "done" });
  });

  it("propagates the failure of the turn", async () => {
    const { tracer } = recordingTracer();
    const inner: Tutor = { runTurn: () => Promise.reject(new Error("model down")) };
    await expect(
      withTurnSpan(inner, tracer).runTurn(INPUT, { emit: () => undefined }, SIGNAL),
    ).rejects.toThrow("model down");
  });
});

describe("tracedAssembler", () => {
  it("records the task id and returns the assembled context", () => {
    const { tracer, spans } = recordingTracer();
    const assembled = { blocks: [] } as unknown as ReturnType<
      NonNullable<TutorDeps["assembler"]>["assemble"]
    >;
    const inner = { assemble: () => assembled };
    const traced = tracedAssembler(inner, tracer).assemble("plan.turn", {} as never);
    expect(traced).toBe(assembled);
    expect(spans[0]).toMatchObject({
      name: "context.assemble",
      attributes: { "aporia.task_id": "plan.turn" },
    });
  });
});

describe("tracedSafety", () => {
  it("records the policy and the verdict kind, not the screened text", () => {
    const { tracer, spans } = recordingTracer();
    const inner = { screen: () => ({ kind: "crisis" as const, category: "self_harm" as const }) };
    const verdict = tracedSafety(inner, tracer).screen({ text: "private words", lang: "en" });
    expect(verdict).toEqual({ kind: "crisis", category: "self_harm" });
    expect(spans[0]).toMatchObject({
      name: "policies.evaluate",
      attributes: { "aporia.policy": "safety.screen" },
    });
    expect(spans[0]?.attributesSet).toEqual({ "aporia.verdict": "crisis" });
    expect(JSON.stringify(spans)).not.toContain("private words");
  });
});
