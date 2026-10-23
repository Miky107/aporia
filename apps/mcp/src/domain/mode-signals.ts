// Which mode a goal or a turn asks for. Two tables over the same five modes: the cues the Skill gives the agent (read by
// meaning), and the keywords the server matches when the agent passes no mode (deterministic, Spanish and English).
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
    cue: "which question is worth asking, whether an idea is new, a hypothesis or an experiment; a paper to understand is learning",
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

const CREATE_VERBS = "idea|intuicion|escribir|componer|crear|write|writing|compose|create";
const CREATE_WORKS =
  "obra|historia|cuento|novela|pelicula|guion|poema|cancion|personaje|story|novel|film|movie|screenplay|poem|song|character|piece|artwork";

/** Ordered by priority: the first row with a match wins. Patterns run on lowercased text without accents. */
const KEYWORDS: readonly KeywordRow[] = [
  {
    mode: "diagnose",
    meaning: "an error, a failure or a symptom",
    patterns: [
      /\b(error|errores|exception|excepcion|traceback|stack ?trace|segfault|crash\w*|bug|sintomas?|symptoms?)\b/,
      /\b(type|reference|syntax|range|value|key|attribute|index|name|runtime|import)error\b/,
      /\b(falla|fallan|fallo|fallando|se rompe|se rompio|se cuelga|se cae|no funciona|no anda|no arranca|no compila)\b/,
      /\bpor ?que (falla|fallan|pasa|ocurre|sucede|no|se rompe|bajo|bajaron|cayo|cayeron)\b/,
      /\b(fails?|failing|failed|broken|not working|stopped working|does not work|doesn'?t work)\b/,
      /\bwhy (does|do|did|is|are)\b.*\b(fail|break|crash|happen|stop|drop|not)\b/,
    ],
  },
  {
    mode: "discover",
    meaning: "a research question, a hypothesis or a paper",
    patterns: [
      /\b(paper|papers|hipotesis|hypothes[ie]s|publicable|novel|estado del arte|state of the art|gap)\b/,
      /\b(pregunta de investigacion|research question|es nuevo|is (this|it) new|vale la pena (investigar|estudiar|preguntar)|worth (asking|investigating|studying))\b/,
      /\bque pregunta\b/,
    ],
  },
  {
    mode: "create",
    meaning: "an idea for a work of one's own",
    patterns: [
      new RegExp(`\\b(${CREATE_VERBS})\\b.*\\b(${CREATE_WORKS})\\b`),
      /\b(cuento|novela|guion|poema|screenplay|poem|short story)\b/,
    ],
  },
  {
    mode: "build",
    meaning: "something to design or build against a requirement",
    patterns: [
      /\b(disenar|diseno|construir|implementar|fabricar|prototipo|design|build|implement|prototype)\b/,
      /\b(requisitos?|requirements?|especificacion)\b/,
    ],
  },
  {
    mode: "learn",
    meaning: "an idea to understand",
    patterns: [
      /\b(entender|comprender|aprender|estudiar|repasar|explicame|understand|learn|study|explain)\b/,
      /\b(que es|como funciona|what is|how does)\b/,
    ],
  },
];

/** The mode the server chose, and the words that chose it (none when it fell back to learn). */
export interface InferredMode {
  readonly mode: Mode;
  readonly signal: string;
  readonly matched?: string;
}

/** Lowercase, no accents, no inverted marks: the form the patterns are written for. */
export const normalize = (text: string): string =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[¿¡]/g, "").toLowerCase();

const firstMatch = (row: KeywordRow, text: string): string | undefined =>
  row.patterns.map((pattern) => pattern.exec(text)?.[0]).find((hit) => hit !== undefined);

/** Later explicit requests supersede earlier ones; negated requests are not intent. */
function lastIntent(text: string, pattern: RegExp): RegExpExecArray | undefined {
  return [...text.matchAll(pattern)]
    .filter((match) => !/\b(no|not|don't)\s+$/.test(text.slice(0, match.index)))
    .at(-1);
}

/** The mode a goal asks for, by the first row of the keyword table that matches; learn when none does. */
export function inferMode(goal: string): InferredMode {
  const text = normalize(goal);
  const research = lastIntent(
    text,
    /\b(quiero (formular|proponer|explorar|generar) (una |nuevas? |mis? )?(hipotesis|ideas)|i want to (formulate|propose|test|generate) (a |new |my )?(hypothes[ie]s|ideas))\b/g,
  );
  const learning = lastIntent(
    text,
    /\b(quiero (entender|aprender|comprender|estudiar)|i want to (understand|learn)|help me understand|explain|explicame|teach me|ayudame a entender)\b/g,
  );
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
