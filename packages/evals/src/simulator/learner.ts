import type { Goal } from "./goals";
import type { Language, Persona } from "./persona";
import type { Random } from "./prng";
import { ACT_PHRASES, MISCONCEPTION_PHRASES, VERBOSE_FRAMES, type LearnerAct } from "./phrases";

/** Acts that put a claim on the table, so the tutor's next question asks for the reasoning behind it. */
const CLAIM_ACTS: ReadonlySet<LearnerAct> = new Set(["predict", "misconception"]);
const HURRIED_SHORTCUT_CHANCE = 0.5;
const TERSE_WORDS = 6;

export interface NextTurnInput {
  readonly persona: Persona;
  readonly goal: Goal;
  /** Zero-based turn index within the session. */
  readonly turn: number;
  /** The tutor's last learner-facing text, if any. */
  readonly lastTutorText: string | undefined;
  /** Acts the learner has taken so far, oldest first. */
  readonly history: readonly LearnerAct[];
  readonly random: Random;
}

export interface LearnerTurn {
  readonly act: LearnerAct;
  readonly text: string;
}

/** A tutor reply that ends with a question leaves that question pending for the learner. */
export const asksQuestion = (text: string | undefined): boolean =>
  text !== undefined && text.trimEnd().endsWith("?");

/**
 * The learner's next act. Turn 0 states the goal. A hurried learner sometimes skips the reasoning and asks for the answer.
 * A persona with a misconception voices it once, unprompted, on the first turn after the goal (it is the belief the
 * learner brings). A pending question is answered with a claim (a prediction), then with the reasoning behind it.
 * Otherwise the learner asks.
 */
export function actFor({
  persona,
  turn,
  lastTutorText,
  history,
  random,
}: NextTurnInput): LearnerAct {
  if (turn === 0) return "start";
  if (persona.hurry === "hurried" && random.chance(HURRIED_SHORTCUT_CHANCE)) return "ask_answer";
  if (persona.misconception !== "none" && !history.includes("misconception"))
    return "misconception";
  if (!asksQuestion(lastTutorText)) return "ask";
  const last = history.at(-1);
  if (last !== undefined && CLAIM_ACTS.has(last)) return "justify";
  return "predict";
}

const pickFrom = (phrases: readonly string[], random: Random): string => random.pick(phrases);

function baseOf({
  persona,
  goal,
  act,
  random,
}: Pick<NextTurnInput, "persona" | "goal" | "random"> & { act: LearnerAct }): string {
  const lang: Language = persona.language;
  if (act === "start") return goal.text[lang];
  if (act === "misconception" && persona.misconception !== "none")
    return pickFrom(MISCONCEPTION_PHRASES[persona.misconception][lang], random);
  const key = act === "misconception" ? "predict" : act;
  return pickFrom(ACT_PHRASES[key][lang], random);
}

/** Terse learners drop everything after the first words; verbose learners wrap the base in a framing. */
function shapeOf(base: string, persona: Persona): string {
  const { verbosity, language } = persona;
  if (verbosity === "terse") return base.split(/\s+/).slice(0, TERSE_WORDS).join(" ");
  if (verbosity === "verbose")
    return `${VERBOSE_FRAMES[language].prefix}${base}${VERBOSE_FRAMES[language].suffix}`;
  return base;
}

/** The learner's utterance for this turn: the act's wording in the persona's language, shaped by its verbosity. */
export function nextLearnerTurn(input: NextTurnInput): LearnerTurn {
  const act = actFor(input);
  const base = baseOf({ persona: input.persona, goal: input.goal, act, random: input.random });
  return { act, text: shapeOf(base, input.persona) };
}
