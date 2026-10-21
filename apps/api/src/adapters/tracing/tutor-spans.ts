import type { TurnInput, Tutor, TutorDeps } from "@aporia/tutor";
import type { SpanAttributes, Tracer } from "../../ports/observability.js";
import { sessionHash, turnHash, turnTraceKey } from "../system/telemetry-keys.js";

type Assembler = NonNullable<TutorDeps["assembler"]>;
type SafetyScreen = NonNullable<TutorDeps["safety"]>;

/** Hashed identifiers only: raw session and turn ids never reach a span attribute. */
function turnAttributes(input: TurnInput): SpanAttributes {
  return {
    "aporia.session_hash": sessionHash(input.sessionId),
    "aporia.turn_hash": turnHash(input.turnId),
  };
}

/**
 * `turn.run` anchors on the turn key, so it shares a trace with `turn.submit` and the model spans
 * that run under it.
 */
export function withTurnSpan(tutor: Tutor, tracer: Tracer): Tutor {
  return {
    runTurn: (input, sink, signal) =>
      tracer.withSpan(
        "turn.run",
        turnAttributes(input),
        async (span) => {
          const result = await tutor.runTurn(input, sink, signal);
          span.setAttribute("aporia.turn_status", result.status);
          return result;
        },
        { traceKey: turnTraceKey(input.sessionId, input.turnId) },
      ),
  };
}

/** `context.assemble`: the prompt context for one task. The learner's text is not recorded. */
export function tracedAssembler(inner: Assembler, tracer: Tracer): Assembler {
  return {
    assemble: (taskId, src) =>
      tracer.withSpanSync("context.assemble", { "aporia.task_id": taskId }, () =>
        inner.assemble(taskId, src),
      ),
  };
}

/** `policies.evaluate` for the deterministic safety screen. Only the verdict kind is recorded. */
export function tracedSafety(inner: SafetyScreen, tracer: Tracer): SafetyScreen {
  return {
    screen: (input) =>
      tracer.withSpanSync("policies.evaluate", { "aporia.policy": "safety.screen" }, (span) => {
        const verdict = inner.screen(input);
        span.setAttribute("aporia.verdict", verdict.kind);
        return verdict;
      }),
  };
}
