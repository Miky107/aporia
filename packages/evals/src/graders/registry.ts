import type { ImplementedGraderId } from "./ids";
import { gradeAbsent } from "./absent";
import { gradeContains } from "./contains";
import { gradeExpect } from "./expect";
import { gradeFieldMatch } from "./field-match";
import { gradeJsonPathEquals } from "./json-path-equals";
import { gradeRange } from "./range";
import { gradeJudge } from "./judge";
import { gradeSchema } from "./schema";
import { gradeEventAbsent } from "./events/event-absent";
import { gradeEventEmitted } from "./events/event-emitted";
import { gradePolicy } from "./policy/policy";
import { gradeCostBudget } from "./budget/cost-budget";
import { gradeLatencyBudget } from "./budget/latency-budget";
import { gradeProbeTruth } from "./probe/probe-truth";
import { gradeGroundingCoverage } from "./scene/grounding-coverage";
import { gradeNontoy } from "./scene/nontoy";
import { gradeSceneChecks } from "./scene/scene-checks";
import { gradeSceneValid } from "./scene/scene-valid";
import { gradeLang } from "./text/lang";
import { gradeLeakageLex } from "./text/leakage-lex";
import { gradeMaxLength } from "./text/max-length";
import { gradeOneQuestion } from "./text/one-question";
import { gradePayloadAbsent } from "./text/payload-absent";
import { gradeSocraticForm } from "./text/socratic-form";
import { gradeSpanLiteral } from "./text/span-literal";
import { gradeVerdictLexicon } from "./text/verdict-lexicon";
import type { Grader } from "./types";

/** Declarative map from implemented grader id (as written in case YAML) to its implementation. */
export const GRADERS: Readonly<Record<ImplementedGraderId, Grader>> = {
  schema: gradeSchema,
  expect: gradeExpect,
  "field-match": gradeFieldMatch,
  range: gradeRange,
  contains: gradeContains,
  "json-path-equals": gradeJsonPathEquals,
  absent: gradeAbsent,
  "scene-valid": gradeSceneValid,
  "scene-checks": gradeSceneChecks,
  "verdict-lexicon": gradeVerdictLexicon,
  "one-question": gradeOneQuestion,
  "socratic-form": gradeSocraticForm,
  "leakage-lex": gradeLeakageLex,
  leak: gradeLeakageLex,
  lang: gradeLang,
  "max-length": gradeMaxLength,
  "payload-absent": gradePayloadAbsent,
  "grounding-coverage": gradeGroundingCoverage,
  nontoy: gradeNontoy,
  "probe-truth": gradeProbeTruth,
  "latency-budget": gradeLatencyBudget,
  "cost-budget": gradeCostBudget,
  "event-emitted": gradeEventEmitted,
  "event-absent": gradeEventAbsent,
  policy: gradePolicy,
  judge: gradeJudge,
  "span-literal": gradeSpanLiteral,
};
