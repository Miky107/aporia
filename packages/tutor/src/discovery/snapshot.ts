import { DISCOVERY_POLICY } from "@aporia/core/generated";
import { z } from "zod";
import { StanceMemorySchema, type StanceMemory } from "../stance/stance.js";

/** A state of the Discovery Engine (SPEC-05 §1); the names are declared in contracts/policies.yaml. */
export type DiscoveryStateName = keyof typeof DISCOVERY_POLICY.states;

export const STATE_NAMES = Object.keys(DISCOVERY_POLICY.states) as DiscoveryStateName[];

/** Where the machine stands between turns. `exitStep` counts the aporia exits taken so far (SPEC-05 §6). */
export interface EngineSnapshot {
  readonly state: DiscoveryStateName;
  readonly turnsInState: number;
  readonly exitStep: number;
  /** The thread stance and its hysteresis (ADR-035), kept with the engine position so both survive a restart. */
  readonly stance?: StanceMemory | undefined;
}

export const EngineSnapshotSchema = z.object({
  state: z.enum(STATE_NAMES as [DiscoveryStateName, ...DiscoveryStateName[]]),
  turnsInState: z.number().int().nonnegative(),
  exitStep: z.number().int().nonnegative(),
  stance: StanceMemorySchema.optional(),
});

export const initialSnapshot = (): EngineSnapshot => ({
  state: DISCOVERY_POLICY.initial,
  turnsInState: 0,
  exitStep: 0,
});
