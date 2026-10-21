import { readFile } from "node:fs/promises";
import { parse } from "yaml";
import { z } from "zod";
import type { Language, Mode, Persona } from "./persona";

/** Parametric input: an entry is a goal the learner brings to the session, in English and optionally Spanish. */
const GoalSchema = z.object({
  id: z.string().min(1),
  text: z.object({ en: z.string().min(1), es: z.string().min(1).optional() }),
});
const GoalsSchema = z.object({ goals: z.array(GoalSchema) });

export interface Goal {
  readonly id: string;
  readonly text: Readonly<Record<Language, string>>;
}

const MODE_ES: Readonly<Record<Mode, string>> = {
  learn: "aprender",
  practice: "practicar",
  studio: "estudio",
  research: "investigación",
  debug: "depurar",
};

/** Validates the parsed goals file. Throws with the path of every problem, so a bad file fails before any session runs. */
export function parseGoals(raw: unknown): Goal[] {
  const parsed = GoalsSchema.safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    );
    throw new Error(`goals file is invalid: ${problems.join("; ")}`);
  }
  return parsed.data.goals.map((goal) => ({
    id: goal.id,
    text: { en: goal.text.en, es: goal.text.es ?? goal.text.en },
  }));
}

export async function loadGoals(path: string): Promise<Goal[]> {
  return parseGoals(parse(await readFile(path, "utf8")));
}

/** Generic goal for a persona when no goals are given: it names the persona's mode and id, never a subject. */
export function placeholderGoal(persona: Persona): Goal {
  return {
    id: `placeholder-${persona.id}`,
    text: {
      en: `I want help with a placeholder goal for ${persona.id} in ${persona.mode} mode.`,
      es: `Quiero ayuda con un objetivo de prueba para ${persona.id} en el modo ${MODE_ES[persona.mode]}.`,
    },
  };
}

/** The goal persona `index` brings: the given goals in turn, or the placeholder when there are none. */
export function goalFor({
  goals,
  persona,
}: {
  readonly goals: readonly Goal[];
  readonly persona: Persona;
}): Goal {
  if (goals.length === 0) return placeholderGoal(persona);
  return goals[persona.index % goals.length] ?? placeholderGoal(persona);
}
