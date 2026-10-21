import { TURN_LIMITS } from "@aporia/core/generated";
import { createAssembler } from "./context/assembler.js";
import { createDefaultFallbackTexts } from "./ports/memory.js";
import type { Tutor } from "./domain/types.js";
import type { ResolvedDeps, TutorDeps } from "./loop/deps.js";
import { runTurn } from "./loop/run-turn.js";
import { createGuardrailsSafetyScreen } from "./safety/guardrails-screen.js";
import { createOutputGuard } from "./text/output-guard.js";

const DEFAULT_TENANCY: ResolvedDeps["tenancy"] = {
  mode: "local",
  privacy: "cloud",
  budget: { limitMicroUsd: null, spentMicroUsd: 0, reservedMicroUsd: 0 },
};

export function resolveDeps(deps: TutorDeps): ResolvedDeps {
  return {
    ...deps,
    limits: { ...TURN_LIMITS, maxTurnMicroUsd: Number.POSITIVE_INFINITY, ...deps.limits },
    tenancy: deps.tenancy ?? DEFAULT_TENANCY,
    aiMode: deps.aiMode ?? "live",
    texts: deps.texts ?? createDefaultFallbackTexts(),
    guard: deps.guard ?? createOutputGuard(() => deps.clock.now()),
    assembler: deps.assembler ?? createAssembler(),
    assessments: deps.assessments,
    safety: deps.safety ?? createGuardrailsSafetyScreen(),
    ...(deps.region === undefined ? {} : { region: deps.region }),
  };
}

/** The `Tutor` port of apps/api (R-07 §7). Everything it touches comes in through `deps`. */
export function createTutor(deps: TutorDeps): Tutor {
  const resolved = resolveDeps(deps);
  return { runTurn: (input, sink, signal) => runTurn(resolved, input, sink, signal) };
}
