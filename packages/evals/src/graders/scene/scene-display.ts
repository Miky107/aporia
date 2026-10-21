import { verifyScene, type VerifyOptions } from "@aporia/tutor";
import { z } from "zod";
import { foldChecks, type Check } from "../checks";
import type { GradeContext, GradeResult } from "../types";
import { materialOf } from "./scene-valid";
import { NO_SCENE, sceneSpecOf } from "./spec";

const OracleSchema = z.object({
  /** The figure lays out at least this many regions (a stack of tables, a row of stages). */
  minRegions: z.number().int().min(1).max(8).optional(),
});

const DISPLAY_ERROR = /^display ([a-z_]+):/;

const textOf = (input: GradeContext["input"], key: string): string | undefined => {
  const value = input?.[key];
  return typeof value === "string" && value !== "" ? value : undefined;
};

/** `display.<code>` for a display-gate error, `scene.undisplayable` for anything that stopped the gate before it ran. */
const ruleIdOf = (error: string): string => {
  const code = DISPLAY_ERROR.exec(error)?.[1];
  return code === undefined ? "scene.undisplayable" : `display.${code}`;
};

const regionsOf = (spec: unknown): number => {
  const layout = (spec as { layout?: { regions?: unknown } }).layout;
  return Array.isArray(layout?.regions) ? layout.regions.length : 0;
};

/** What the composer was given alongside the case: the request's words and language, and the material the figure may cite. */
function optionsOf(context: GradeContext | undefined): VerifyOptions {
  const intent = textOf(context?.input, "intent");
  const lang = textOf(context?.input, "lang");
  const { sources, facts } = materialOf(context?.input);
  return {
    maxRung: "primitive",
    ...(intent === undefined ? {} : { intent }),
    ...(lang === undefined ? {} : { lang }),
    ...(sources.length > 0 ? { sources } : {}),
    ...(facts.length > 0 ? { facts } : {}),
  };
}

/** The layout holds at least `wanted` regions; no check when the case does not ask. */
function layoutChecks(spec: unknown, wanted: number | undefined): Check[] {
  if (wanted === undefined) return [];
  const regions = regionsOf(spec);
  return [
    {
      ok: regions >= wanted,
      label: `layout has ${String(regions)} regions, expected at least ${String(wanted)}`,
    },
  ];
}

/**
 * What a learner would see, judged by the same gate the tutor composes against (`verifyScene` at the primitive rung):
 * no raw ids, clipped or overlapping text, unbound or dead controls, flat plots, cut tables; and, as quality, a figure
 * that draws something, controls that move what the request names and joints that stay attached and turn their pieces.
 * ruleIds are `display.<code>`. Oracle (optional): `minRegions` (the layout has at least that many regions). The request's
 * `intent` and `lang` come from the case input, so the thin-figure check sees the same words the composer was given.
 */
export function gradeSceneDisplay(
  _expected: unknown,
  actual: unknown,
  context?: GradeContext,
): GradeResult {
  const spec = sceneSpecOf(actual);
  if (spec === undefined) return { ...NO_SCENE, ruleIds: ["scene.missing"] };
  const oracle = OracleSchema.safeParse(context?.oracle ?? {});
  if (!oracle.success)
    return {
      pass: false,
      score: 0,
      details: "scene-display oracle has an invalid minRegions field",
    };
  const checked = verifyScene(spec, optionsOf(context));
  const layout = layoutChecks(spec, oracle.data.minRegions);
  const display: Check[] = checked.ok
    ? [{ ok: true, label: "display gate" }]
    : checked.errors.map((label) => ({ ok: false, label }));
  const folded = foldChecks([...display, ...layout]);
  if (folded.pass) return { ...folded, details: "the figure passes the display gate" };
  const ruleIds = [
    ...(checked.ok ? [] : checked.errors.map(ruleIdOf)),
    ...(layout.some((c) => !c.ok) ? ["scene.layout"] : []),
  ];
  return { ...folded, ruleIds: [...new Set(ruleIds)] };
}
