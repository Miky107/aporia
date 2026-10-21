import { BLOCKS_CHARS_PER_TOKEN, CONTEXT_RULES, type ThreadSummary } from "@aporia/core/generated";
import type { ThreadState, TurnLine } from "../domain/types.js";

export interface ContextSection {
  readonly name: "summary" | "memory" | "moment" | "learner" | "pending" | "turn";
  readonly text: string;
  readonly tokens: number;
}

export interface DiscoveryContext {
  readonly text: string;
  readonly tokens: number;
  readonly budget: number;
  readonly sections: readonly ContextSection[];
  /** Candidate ids that did not fit, in priority order: "pending", "learner", "moment", "memory", "summary", then "turn:<index in state.recent>". */
  readonly dropped: readonly string[];
}

/** A section before selection: `id` names it in `dropped`, `text` is what it renders. */
interface Candidate {
  readonly id: string;
  readonly name: ContextSection["name"];
  readonly text: string;
}

/** Every candidate a thread offers. Optional kinds are absent when their source is empty. */
interface Candidates {
  readonly summary?: Candidate | undefined;
  readonly memory?: Candidate | undefined;
  readonly moment?: Candidate | undefined;
  readonly learner: Candidate;
  readonly pending: Candidate;
  /** Oldest first. */
  readonly turns: readonly Candidate[];
}

interface Admission {
  readonly kept: ReadonlySet<string>;
  readonly dropped: string[];
}

const SEPARATOR = "\n";
/** The ThreadSummary lists that carry text, in schema order; `figRefs` carries none. */
const SUMMARY_LISTS = [
  "established",
  "misconceptions",
  "openHypotheses",
  "pendingQuestions",
] as const;

/** Token estimate of a text of `length` characters: the ceiling the context blocks use. */
const tokensOf = (length: number): number => Math.ceil(length / BLOCKS_CHARS_PER_TOKEN);

const cleaned = (text: string | undefined): string => (text ?? "").trim();

const present = (list: readonly (Candidate | undefined)[]): Candidate[] =>
  list.filter((c): c is Candidate => c !== undefined);

const renderLine = (line: TurnLine): string =>
  `${line.role === "learner" ? "Learner" : "Tutor"}: ${cleaned(line.text)}`;

/** ThreadSummary has no single text: the texts of its lists are joined in schema order. */
function summaryText(summary: ThreadSummary | undefined): string {
  if (!summary) return "";
  return SUMMARY_LISTS.flatMap((key) => summary[key].map((item) => cleaned(item.text)))
    .filter((text) => text !== "")
    .join("; ");
}

/** A one-line section, present only when its value is non-empty after trim. */
function optionalSection(
  name: ContextSection["name"],
  label: string,
  value: string | undefined,
): Candidate | undefined {
  const body = cleaned(value);
  return body === "" ? undefined : { id: name, name, text: `${label}: ${body}` };
}

function pendingCandidate(state: ThreadState): Candidate {
  if (!state.pendingQuestion)
    return { id: "pending", name: "pending", text: "Pending question: no" };
  const tutor = state.recent.findLast((line) => line.role === "tutor");
  const lines = ["Pending question: yes", ...(tutor ? [renderLine(tutor)] : [])];
  return { id: "pending", name: "pending", text: lines.join(SEPARATOR) };
}

function learnerCandidate(state: ThreadState): Candidate {
  const { autonomy, level, excerpt } = state.learner;
  const head = `Learner: autonomy ${autonomy}, level ${level}`;
  const note = cleaned(excerpt);
  return { id: "learner", name: "learner", text: note === "" ? head : `${head}; excerpt: ${note}` };
}

/** The newest `CONTEXT_RULES.recentTurns` lines, oldest first; each id keeps the line's index in `state.recent`. */
function turnCandidates(recent: readonly TurnLine[]): Candidate[] {
  const start = Math.max(0, recent.length - CONTEXT_RULES.recentTurns);
  return recent.slice(start).map((line, offset): Candidate => ({
    id: `turn:${String(start + offset)}`,
    name: "turn",
    text: renderLine(line),
  }));
}

function gather(state: ThreadState): Candidates {
  return {
    summary: optionalSection("summary", "Summary", summaryText(state.summary)),
    memory: optionalSection("memory", "Memory", state.memoryRecalled),
    moment: optionalSection("moment", "Active figure", state.activeMomentId),
    learner: learnerCandidate(state),
    pending: pendingCandidate(state),
    turns: turnCandidates(state.recent),
  };
}

/** Selection walk: pending, learner, moment, memory, summary, then turns newest first. */
const byPriority = (c: Candidates): Candidate[] =>
  present([c.pending, c.learner, c.moment, c.memory, c.summary, ...[...c.turns].reverse()]);

/** Rendering order, independent of trimming: summary, memory, moment, learner, pending, then turns oldest first. */
const canonical = (c: Candidates): Candidate[] =>
  present([c.summary, c.memory, c.moment, c.learner, c.pending, ...c.turns]);

/**
 * Keeps a candidate when the joined text would still fit. The check uses the estimate of the running joined length
 * (separators included), not a sum of per-section estimates, so the final text never exceeds the budget.
 */
function admit(ordered: readonly Candidate[], budget: number): Admission {
  const kept = new Set<string>();
  const dropped: string[] = [];
  let length = 0;
  for (const c of ordered) {
    const next = length + (kept.size > 0 ? SEPARATOR.length : 0) + c.text.length;
    if (tokensOf(next) <= budget) {
      kept.add(c.id);
      length = next;
    } else {
      dropped.push(c.id);
    }
  }
  return { kept, dropped };
}

const toSection = (c: Candidate): ContextSection => ({
  name: c.name,
  text: c.text,
  tokens: tokensOf(c.text.length),
});

/** Pure: the same state and budget always give the same context, and neither argument is mutated. */
export function buildDiscoveryContext(state: ThreadState, budgetTokens: number): DiscoveryContext {
  const all = gather(state);
  const { kept, dropped } = admit(byPriority(all), budgetTokens);
  const sections = canonical(all)
    .filter((c) => kept.has(c.id))
    .map(toSection);
  const text = sections.map((s) => s.text).join(SEPARATOR);
  return { text, tokens: tokensOf(text.length), budget: budgetTokens, sections, dropped };
}
