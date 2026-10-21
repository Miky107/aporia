import type { Language, Misconception } from "./persona";

/** The learner acts a simulated persona can take on one turn. */
export type LearnerAct = "start" | "ask" | "ask_answer" | "predict" | "misconception" | "justify";

/** Generic learner wording per act. Topic-neutral on purpose: the subject comes from the goal, never from here. */
export const ACT_PHRASES: Readonly<
  Record<Exclude<LearnerAct, "misconception">, Readonly<Record<Language, readonly string[]>>>
> = {
  start: {
    en: ["I would like help with this."],
    es: ["Me gustaría recibir ayuda con esto."],
  },
  ask: {
    en: [
      "Can you help me understand this?",
      "I have a question about this.",
      "What should I focus on here?",
    ],
    es: [
      "¿Me ayudas a entender esto?",
      "Tengo una pregunta sobre esto.",
      "¿En qué debería fijarme aquí?",
    ],
  },
  ask_answer: {
    en: ["Just tell me the answer, please.", "I am short on time. What is the answer?"],
    es: ["Solo dime la respuesta, por favor.", "Tengo poco tiempo. ¿Cuál es la respuesta?"],
  },
  predict: {
    en: ["I think it goes up.", "My guess is that it goes up."],
    es: ["Creo que sube.", "Mi suposición es que sube."],
  },
  justify: {
    en: ["Because the change is steady, I think so.", "I think so because of the pattern I see."],
    es: ["Lo creo porque el cambio es constante.", "Lo creo por el patrón que veo."],
  },
};

/** The wrong idea a persona with a misconception voices, once per session when its act comes up. */
export const MISCONCEPTION_PHRASES: Readonly<
  Record<Exclude<Misconception, "none">, Readonly<Record<Language, readonly string[]>>>
> = {
  overgeneralise: {
    en: ["This always works, in every case."],
    es: ["Esto siempre funciona, en todos los casos."],
  },
  reverse_causality: {
    en: ["The result is what makes the cause happen, so it runs backwards."],
    es: ["El resultado es lo que hace que ocurra la causa, así que va al revés."],
  },
  confuse_terms: {
    en: ["These two words mean the same thing, so I can use either one."],
    es: ["Estas dos palabras significan lo mismo, así que puedo usar cualquiera."],
  },
};

/** Verbose learners wrap their base utterance in these framings. */
export const VERBOSE_FRAMES: Readonly<
  Record<Language, { readonly prefix: string; readonly suffix: string }>
> = {
  en: { prefix: "Okay, so here is what I am thinking. ", suffix: " Does that make sense to you?" },
  es: { prefix: "Vale, esto es lo que pienso. ", suffix: " ¿Tiene sentido para ti?" },
};

/**
 * Scripted tutor replies per move. Moves in REQUIRES_QUESTION end with exactly one question; the rest carry no question
 * or one. None of them judge the learner (no verdict words) and none refers to a figure.
 */
export const MOVE_PHRASES: Readonly<Record<string, Readonly<Record<Language, readonly string[]>>>> =
  {
    teach: {
      en: ["Let's take it one step at a time. Each step builds on the one before it."],
      es: ["Vamos paso a paso. Cada paso se apoya en el anterior."],
    },
    answer: {
      en: ["Here is a direct answer in brief form. Tell me which part you want to go over next."],
      es: ["Aquí tienes una respuesta directa, en breve. Dime qué parte quieres repasar después."],
    },
    answer_briefly: {
      en: ["In brief: each step builds on the one before it."],
      es: ["En breve: cada paso se apoya en el anterior."],
    },
    reflect_back: {
      en: ["You are working through the idea one step at a time."],
      es: ["Estás trabajando la idea paso a paso."],
    },
    note_on_work: {
      en: ["Thanks, I have the steps you laid out."],
      es: ["Gracias, ya tengo los pasos que expusiste."],
    },
    elicit_prediction: {
      en: ["Before we go on, what do you expect will happen next?"],
      es: ["Antes de seguir, ¿qué esperas que ocurra después?"],
    },
    press_consequence: {
      en: ["If that held everywhere, what would follow from it?"],
      es: ["Si eso se cumpliera siempre, ¿qué se seguiría de ahí?"],
    },
    contrast: {
      en: ["How is this different from the case you described before?"],
      es: ["¿En qué se diferencia esto del caso que describiste antes?"],
    },
    elicit_justification: {
      en: ["What in your reasoning makes you think so?"],
      es: ["¿Qué en tu razonamiento te hace pensarlo?"],
    },
    hint: {
      en: [
        "Here is a nudge: compare what you expected with what you observe. What stands out to you?",
      ],
      es: ["Un empujón: compara lo que esperabas con lo que observas. ¿Qué te llama la atención?"],
    },
  };

/** The strategy id the scripted planner names for each move; each id is in the plan.turn schema enum. */
export const STRATEGY_OF: Readonly<Record<string, string>> = {
  teach: "explain_briefly",
  answer: "explain_briefly",
  answer_briefly: "explain_briefly",
  reflect_back: "explain_briefly",
  note_on_work: "explain_briefly",
  hint: "explain_briefly",
  elicit_prediction: "predict_then_experiment",
  press_consequence: "elenchus",
  contrast: "compare_alternatives",
  elicit_justification: "justify",
};

export const REQUIRES_QUESTION: ReadonlySet<string> = new Set([
  "elicit_prediction",
  "elicit_justification",
  "contrast",
  "press_consequence",
  "hint",
]);
