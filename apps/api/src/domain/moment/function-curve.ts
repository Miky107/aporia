import { truncate } from "../text.js";
import { fillTemplate, FUNCTION_CURVE_SPEC_TEMPLATE, type TemplateHoles } from "./template.js";
import { MOMENT_TITLE_MAX, type Moment } from "./moment.js";

export const DEFAULT_CURVE_EXPR = "x^2";

/** Default fill for function-curve.yaml. The checks match the default expression. */
export const DEFAULT_CURVE_HOLES: TemplateHoles = {
  expr: DEFAULT_CURVE_EXPR,
  domain: [-3, 3],
  checks: [{ at: { x: 1 }, expect: { y: 1 }, tol: 1e-9 }],
  xLabel: "x",
  yRange: [-1, 10],
  yLabel: "f(x)",
};

export const DEFAULT_CONTROL_VALUE = 0;

export interface CurveMomentInput {
  readonly id: string;
  readonly threadId: string;
  readonly sessionId: string;
  readonly turnId: string;
  readonly parentMomentId: string | null;
  readonly figNumber: number;
  readonly now: Date;
}

export function buildFunctionCurveMoment(input: CurveMomentInput): Moment {
  return {
    id: input.id,
    threadId: input.threadId,
    sessionId: input.sessionId,
    turnId: input.turnId,
    parentMomentId: input.parentMomentId,
    title: truncate(`f(x) = ${DEFAULT_CURVE_EXPR}`, MOMENT_TITLE_MAX),
    figNumber: input.figNumber,
    pinnedName: null,
    spec: fillTemplate(FUNCTION_CURVE_SPEC_TEMPLATE, DEFAULT_CURVE_HOLES),
    userParams: { x0: DEFAULT_CONTROL_VALUE },
    activityId: null,
    createdAt: input.now,
  };
}
