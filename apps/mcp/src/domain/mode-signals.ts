// Which mode a goal or a turn asks for. Two tables over the same five modes: the cues the Skill gives the agent (read by
// meaning), and the English keywords the server matches when the agent passes no mode (deterministic).
import type { Mode } from "./types.js";

/** What the agent reads in a message to choose a mode, with examples in the person's words. */
export interface ModeCue {
  readonly mode: Mode;
  readonly cue: string;
  readonly examples: readonly string[];
}

/** The Skill's signal table, in the order the agent should weigh it. */
export const MODE_CUES: readonly ModeCue[] = [
  {
    mode: "diagnose",
    cue: "something fails or happens and they want the cause: an error, a log, a symptom",
    examples: [
      "why does this fail?",
      "what caused this?",
      "TypeError: …",
      "my plant keeps wilting",
    ],
  },
  {
    mode: "discover",
    cue: "which question is worth asking, whether an idea is new or a result real, a hypothesis or an experiment; a paper to understand is learning",
    examples: ["which question is worth investigating?", "is this new?", "this paper claims…"],
  },
  {
    mode: "create",
    cue: "a vague idea for a work of their own: a story, a film, a song, a piece",
    examples: ["I have a vague idea for a story", "I want to write a short story"],
  },
  {
    mode: "build",
    cue: "design, build or solve something against a requirement",
    examples: ["I want to design…", "I want to build…", "it must hold 20 kg"],
  },
  {
    mode: "learn",
    cue: "understand or learn an idea (the fallback when nothing else fits)",
    examples: ["I want to understand…", "I want to learn…", "how does X work?"],
  },
];

/** One row of the server's keyword table: the patterns that point to a mode, and what they mean. */
interface KeywordRow {
  readonly mode: Mode;
  readonly meaning: string;
  readonly patterns: readonly RegExp[];
}

const CREATE_VERBS = "idea|write|writing|compose|create";
const CREATE_WORKS = "story|novel|film|movie|screenplay|poem|song|character|piece|artwork";

/** Ordered by priority: the first row with a match wins. Patterns run on lowercased text without diacritics. */
const KEYWORDS: readonly KeywordRow[] = [
  {
    mode: "diagnose",
    meaning: "an error, a failure or a symptom",
    patterns: [
      /\b(errors?|exceptions?|traceback|stack ?trace|segfault|crash\w*|bug|symptoms?)\b/,
      /\b(type|reference|syntax|range|value|key|attribute|index|name|runtime|import)error\b/,
      /\b(fails?|failing|failed|broken|not working|stopped working|does not work|doesn'?t work|won'?t (start|build|compile|run))\b/,
      /\bwhy (does|do|did|is|are)\b.*\b(fail|break|crash|happen|stop|drop|not)\b/,
    ],
  },
  {
    mode: "discover",
    meaning: "a research question, a hypothesis or a paper",
    patterns: [
      /\b(papers?|hypothes[ie]s|publishable|novel|state of the art|gap)\b/,
      /\b(research question|is (this|it) new|worth (asking|investigating|studying))\b/,
      /\bwhich question\b/,
      /\b(a\/b test|ab test|experiment|significan\w*|p[- ]?value|control group|sample size)\b/,
      /\bis (that|this|the|my) (difference|effect|result|finding)s? real\b/,
    ],
  },
  {
    mode: "create",
    meaning: "an idea for a work of one's own",
    patterns: [
      new RegExp(`\\b(${CREATE_VERBS})\\b.*\\b(${CREATE_WORKS})\\b`),
      /\b(screenplay|poem|short story)\b/,
    ],
  },
  {
    mode: "build",
    meaning: "something to design or build against a requirement",
    patterns: [
      /\b(design|build|implement|prototype|fabricate)\b/,
      /\b(requirements?|specification)\b/,
    ],
  },
  {
    mode: "learn",
    meaning: "an idea to understand",
    patterns: [/\b(understand|learn|study|review|explain)\b/, /\b(what is|how does)\b/],
  },
];

/** The mode the server chose, and the words that chose it (none when it fell back to learn). */
export interface InferredMode {
  readonly mode: Mode;
  readonly signal: string;
  readonly matched?: string;
}

/** Lowercase without diacritics: the form the patterns are written for. */
export const normalize = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const firstMatch = (row: KeywordRow, text: string): string | undefined =>
  row.patterns.map((pattern) => pattern.exec(text)?.[0]).find((hit) => hit !== undefined);

const NEGATED = /\b(not|don'?t|no longer)\b/;
const WANT = "i (?:do not |don'?t |no longer )?want to";
const RESEARCH_INTENT = new RegExp(
  `\\b${WANT} (?:formulate|propose|test|generate) (?:a |new |my )?(?:hypothes[ie]s|ideas)\\b`,
  "g",
);
const LEARNING_INTENT = new RegExp(
  `\\b(?:${WANT} (?:understand|learn|study)|help me understand|explain|teach me)\\b`,
  "g",
);

/** Later explicit requests supersede earlier ones; a negated request ("I don't want to…") is not intent. */
function lastIntent(text: string, pattern: RegExp): RegExpExecArray | undefined {
  return [...text.matchAll(pattern)].filter((match) => !NEGATED.test(match[0])).at(-1);
}

/** The mode a goal asks for, by the first row of the keyword table that matches; learn when none does. */
export function inferMode(goal: string): InferredMode {
  const text = normalize(goal);
  const research = lastIntent(text, RESEARCH_INTENT);
  const learning = lastIntent(text, LEARNING_INTENT);
  if (research && (!learning || research.index > learning.index))
    return { mode: "discover", signal: "explicit research intent", matched: research[0] };
  const diagnosis = KEYWORDS[0];
  if (learning && diagnosis && firstMatch(diagnosis, text) === undefined)
    return { mode: "learn", signal: "explicit learning intent", matched: learning[0] };
  const hit = KEYWORDS.map((row) => ({ row, matched: firstMatch(row, text) })).find(
    (candidate) => candidate.matched !== undefined,
  );
  return hit?.matched === undefined
    ? { mode: "learn", signal: "no signal matched; learn is the default" }
    : { mode: hit.row.mode, signal: hit.row.meaning, matched: hit.matched };
}

/** One sentence that says which signal chose the mode. */
export const inferenceText = (inferred: InferredMode): string =>
  inferred.matched === undefined
    ? `Mode inferred: ${inferred.mode} (${inferred.signal}).`
    : `Mode inferred: ${inferred.mode}, from "${inferred.matched}" (${inferred.signal}).`;
