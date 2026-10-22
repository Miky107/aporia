import { interactionCount } from "./params.js";
import { indexed, violation, type Rule, type Violation } from "../violation.js";

const tooMany = (
  rule: string,
  path: string,
  what: string,
  [count, max]: readonly [number, number],
): Violation[] =>
  count > max
    ? [violation(rule, path, `${String(count)} ${what}, at most ${String(max)} allowed`)]
    : [];

const countOfType =
  (type: string) =>
  (spec: Parameters<Rule["check"]>[0]): number =>
    spec.primitives.filter((p) => p.type === type).length;

export const maxPrimitives: Rule = {
  id: "max-primitives",
  check: (spec, { catalog }) =>
    tooMany("max-primitives", "primitives", "primitives", [
      spec.primitives.length,
      catalog.rules.maxPrimitives,
    ]),
};

export const maxControls: Rule = {
  id: "max-controls",
  check(spec, { catalog }) {
    return tooMany("max-controls", "interaction", "controls", [
      interactionCount(spec),
      catalog.rules.maxControls,
    ]);
  },
};

export const maxReadouts: Rule = {
  id: "max-readouts",
  check: (spec, { catalog }) =>
    tooMany("max-readouts", "primitives", "label-readouts", [
      countOfType("label-readout")(spec),
      catalog.rules.maxReadouts,
    ]),
};

export const maxPredictionOverlays: Rule = {
  id: "max-prediction-overlays",
  check: (spec, { catalog }) =>
    tooMany("max-prediction-overlays", "primitives", "prediction-overlays", [
      countOfType("prediction-overlay")(spec),
      catalog.rules.maxPredictionOverlays,
    ]),
};

/** Neutral tones: the base ink and the muted grey carry no hue, so they never count against the palette. */
const NEUTRAL_TONES: ReadonlySet<unknown> = new Set(["ink", "muted"]);

/** Distinct explicit hued tones (accent, tension, …), not counting the neutral `ink` and `muted`. */
export const maxTones: Rule = {
  id: "max-tones",
  check(spec, { catalog }) {
    const tones = new Set(
      indexed(spec).flatMap(({ p }) =>
        typeof p["tone"] === "string" && !NEUTRAL_TONES.has(p["tone"]) ? [p["tone"]] : [],
      ),
    );
    return tooMany("max-tones", "primitives", `tones (${[...tones].join(", ")})`, [
      tones.size,
      catalog.rules.maxTones,
    ]);
  },
};
