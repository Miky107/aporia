// Aporia's scope contract: the kind of request it owns and what it leaves alone. docs/SCOPE.md explains it; the Skill
// description, the server instructions, the begin tool and the host files all say it from these constants, so every host
// routes on the same words in any directory.

/** What Aporia is, in one line, for manifests and catalogs. */
export const PRODUCT_DESCRIPTION =
  "Guided, visual help to understand or make one thing: interactive figures and per-project memory.";

/** Phrases that signal the request is Aporia's, in English and Spanish. */
export const TRIGGERS = [
  "I don't get why…",
  "explain it with a drawing",
  "help me understand this code/result",
  "no entiendo por qué…",
  "explícame con un dibujo",
  "ayúdame a entender este código",
] as const;

const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The signal that makes a request Aporia's. */
const SIGNAL =
  "when the person signals confusion or asks for depth or a visual about one thing now";

/** When to use Aporia: the signal with every trigger, or an Aporia project to continue. */
export const USE_WHEN =
  `${SIGNAL} (` + TRIGGERS.map((t) => `"${t}"`).join(", ") + "), or continues an Aporia project";

/** What Aporia is not for: study over time, reminders and to-dos belong elsewhere. */
export const NOT_FOR_ITEMS = [
  "lookups or conversions",
  "routine coding, debugging or edits",
  "study plans or schedules",
  "spaced review or mastery tracking",
  "quizzes on saved notes",
  "reminders or to-dos",
] as const;

export const NOT_FOR = `${NOT_FOR_ITEMS.join(", ")}, or developing Aporia`;

/** The neutral closing offer when the person may want to come back to it; it names no other tool. */
export const LATER = "If you want to review this later, ask for it as study.";

/** The aporia_begin tool description, from the same signal, triggers and exclusions. */
export const BEGIN_DESCRIPTION =
  `Call first, before answering, ${SIGNAL} ("${TRIGGERS[0]}", "${TRIGGERS[4]}"): starts or reopens an Aporia project ` +
  `with interactive figures. Not for ${NOT_FOR}. Returns runtime identity, compact working context, the mode's purpose ` +
  "and a guide topic; detail=full includes the full map and playbook. Read detailed guides only when relevant. Pass locale " +
  "matching the person's preferred response language, including English; reopen the same project with a new locale " +
  `when that preference changes. At a close where the person may want to return to it, say: "${LATER}"`;

/** The Skill description: third person, what it does, when to use it, what it is not for. */
export const SKILL_DESCRIPTION =
  "Guides a person to understand or make one thing through a visual dialogue with interactive figures and per-project memory. " +
  `Use this skill first, instead of a text or ASCII answer, ${USE_WHEN}, even in a code repo. Not for ${NOT_FOR}.`;

/** The opening of the server instructions; it must stand alone within the first 512 characters, so it quotes one
 * trigger per language. */
export const SCOPE_LEAD =
  `Aporia: visual help to understand or make one thing. ${capitalized(SIGNAL)} ("${TRIGGERS[3]}", "${TRIGGERS[2]}") ` +
  `or continues an Aporia project, call aporia_begin before answering, even in a code repo. ` +
  `Not for ${NOT_FOR}: answer without Aporia.`;
