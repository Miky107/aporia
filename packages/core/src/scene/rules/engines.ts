import { parse } from "../../expression/index.js";
import { violation, type Rule, type Violation } from "../violation.js";

/** Mirrors contracts `simulation` bounds; scene-runtime enforces the same ceilings at run time. */
export const MAX_SIM_STEPS = 20000;
export const MAX_SIM_STATE = 8;

const RULE_ID = "simulation-bounded";
const at = (field: string, message: string): Violation =>
  violation(RULE_ID, `model.simulation.${field}`, message);

/** A simulation stays within its step budget and state size, and only observes variables it has. */
export const simulationBounded: Rule = {
  id: RULE_ID,
  check(spec) {
    const sim = spec.model.simulation;
    if (!sim) return [];
    const steps = Math.ceil(sim.horizon / sim.dt);
    const keys = Object.keys(sim.state);
    return [
      ...(steps > MAX_SIM_STEPS
        ? [
            at(
              "horizon",
              `horizon/dt is ${String(steps)} steps, at most ${String(MAX_SIM_STEPS)} allowed`,
            ),
          ]
        : []),
      ...(keys.length > MAX_SIM_STATE
        ? [
            at(
              "state",
              `${String(keys.length)} state variables, at most ${String(MAX_SIM_STATE)} allowed`,
            ),
          ]
        : []),
      ...(sim.observe ?? [])
        .filter((name) => !keys.includes(name))
        .map((name) => at("observe", `'${name}' is not a state variable`)),
    ];
  },
};

const STEP_ID = "simulation-step-complete";
const stepAt = (key: string, message: string): Violation =>
  violation(STEP_ID, `model.simulation.step.${key}`, message);

/** `step` has exactly one parsable expression per state variable. */
export const simulationStepComplete: Rule = {
  id: STEP_ID,
  check(spec) {
    const sim = spec.model.simulation;
    if (!sim) return [];
    const state = Object.keys(sim.state);
    const step = Object.keys(sim.step);
    return [
      ...state
        .filter((k) => !step.includes(k))
        .map((k) => stepAt(k, `state variable '${k}' has no step expression`)),
      ...step
        .filter((k) => !state.includes(k))
        .map((k) => stepAt(k, `'${k}' is not a state variable`)),
      ...Object.entries(sim.step).flatMap(([k, expr]) => {
        const parsed = parse(expr);
        return parsed.ok ? [] : [stepAt(k, parsed.error.message)];
      }),
    ];
  },
};
