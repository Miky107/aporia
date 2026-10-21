import type { SceneSpec } from "../session/contracts";
import { splitQuestion } from "./questionSplit";
import { stateTurnOf } from "./threadData";
import type {
  Figure,
  LearnerItem,
  ThreadData,
  ThreadItem,
  TurnNote,
  TutorItem,
} from "./threadTypes";

/** A tutor turn inside a card: narration, and the question once the turn is complete. */
export interface SayEntry {
  readonly kind: "say";
  readonly key: string;
  readonly text: string;
  readonly question: string | null;
  readonly streaming: boolean;
  readonly notes: readonly TurnNote[];
  readonly memory: string | null;
  /** A later entry exists, so this one goes quiet. */
  readonly past: boolean;
  /** The question waits for the learner; the composer answers it. */
  readonly open: boolean;
}

/** Something the learner wrote, inside the card it was about. */
export interface MeEntry {
  readonly kind: "me";
  readonly key: string;
  readonly text: string;
  readonly role: LearnerItem["role"];
  readonly past: boolean;
}

export type CardEntry = SayEntry | MeEntry;

/** One idea in the column: its figures (none for a talk card) and the exchange about them. */
export interface SceneCard {
  readonly kind: "card";
  readonly key: string;
  /** Figures of one idea, oldest first; each later one transforms the card's figure in place. */
  readonly figures: readonly Figure[];
  /** The earlier figure this card branched from or builds on, shown as a link back. */
  readonly from: Figure | null;
  /** The learner's question that opened a branch card. */
  readonly lead: MeEntry | null;
  readonly entries: readonly CardEntry[];
  /** The newest card, where the conversation is happening. */
  readonly current: boolean;
}

/** The learner's request before any card exists. */
export interface PromptBlock {
  readonly kind: "prompt";
  readonly key: string;
  readonly text: string;
}

export interface ThinkingBlock {
  readonly kind: "thinking";
  readonly key: "thinking";
}

export type ColumnBlock = SceneCard | PromptBlock | ThinkingBlock;

interface Draft {
  readonly key: string;
  readonly figures: Figure[];
  readonly from: Figure | null;
  readonly lead: LearnerItem | null;
  readonly items: ThreadItem[];
}

interface Layout {
  readonly data: ThreadData;
  readonly prompts: LearnerItem[];
  readonly drafts: Draft[];
  /** Card of each placed figure. */
  readonly owner: Map<string, Draft>;
}

function newDraft(
  layout: Layout,
  key: string,
  from: Figure | null,
  lead: LearnerItem | null = null,
): Draft {
  const draft: Draft = { key, figures: [], from, lead, items: [] };
  layout.drafts.push(draft);
  return draft;
}

function place(layout: Layout, draft: Draft, figure: Figure): void {
  draft.figures.push(figure);
  layout.owner.set(figure.momentId, draft);
}

/** The newest card continues an idea when the figure, or the figure it branched from, is in it. */
function inTail(layout: Layout, momentId: string | null): boolean {
  const tail = layout.drafts.at(-1);
  if (momentId === null || tail === undefined) {
    return false;
  }
  return layout.owner.get(momentId) === tail || tail.from?.momentId === momentId;
}

/**
 * A branch still waiting for its figure takes one that grows from the same idea it was opened from, even when
 * the figure names another state of that idea as its parent than the one the learner asked from.
 */
function awaitsBranch(layout: Layout, momentId: string | null): boolean {
  const tail = layout.drafts.at(-1);
  if (momentId === null || tail?.from == null || tail.figures.length > 0) {
    return false;
  }
  const idea = layout.owner.get(tail.from.momentId);
  return idea !== undefined && layout.owner.get(momentId) === idea;
}

function figureOf(data: ThreadData, momentId: string | null): Figure | null {
  return momentId === null ? null : (data.figures[momentId] ?? null);
}

/** About the newest card, or free: it joins that card. About an older figure: it opens a linked branch. */
function placeLearner(layout: Layout, item: LearnerItem): void {
  const tail = layout.drafts.at(-1);
  if (tail === undefined) {
    layout.prompts.push(item);
    return;
  }
  const from = figureOf(layout.data, item.fromMomentId);
  if (from === null || inTail(layout, from.momentId)) {
    tail.items.push(item);
    return;
  }
  newDraft(layout, `card-${item.id}`, from, item);
}

/** Same idea as the newest card: a new state of its figure. A new idea: a new card, linked to its parent. */
function placeFigures(layout: Layout, turn: TutorItem): void {
  let created = 0;
  for (const id of turn.figureIds) {
    const figure = layout.data.figures[id];
    const tail = layout.drafts.at(-1);
    if (figure === undefined) {
      continue;
    }
    if (
      tail !== undefined &&
      (inTail(layout, figure.parentMomentId) || awaitsBranch(layout, figure.parentMomentId))
    ) {
      place(layout, tail, figure);
      continue;
    }
    const key = created === 0 ? `card-${turn.id}` : `card-${turn.id}-${id}`;
    place(layout, newDraft(layout, key, figureOf(layout.data, figure.parentMomentId)), figure);
    created += 1;
  }
}

/** The figure was transformed by this turn rather than created by it. */
function patchedBy(figure: Figure, turnId: string): boolean {
  if (figure.turnId === turnId) {
    return false;
  }
  return (
    stateTurnOf(figure) === turnId || (figure.past ?? []).some((state) => state.turnId === turnId)
  );
}

/** Narration sits with the turn's first figure, else with a figure it transformed, else in the newest card. */
function turnTarget(layout: Layout, turn: TutorItem): Draft {
  const own = turn.figureIds.map((id) => layout.owner.get(id)).find((draft) => draft !== undefined);
  if (own !== undefined) {
    return own;
  }
  const { data } = layout;
  const patched = data.figureOrder
    .map((id) => data.figures[id])
    .find((figure) => figure !== undefined && patchedBy(figure, turn.turnId));
  if (patched !== undefined && !inTail(layout, patched.momentId)) {
    return newDraft(layout, `card-${turn.id}`, patched);
  }
  return layout.drafts.at(-1) ?? newDraft(layout, `card-${turn.id}`, null);
}

function hasContent(turn: TutorItem): boolean {
  return turn.text !== "" || turn.notes.length > 0 || turn.memory !== null;
}

function placeTutor(layout: Layout, turn: TutorItem): void {
  placeFigures(layout, turn);
  if (hasContent(turn)) {
    turnTarget(layout, turn).items.push(turn);
  }
}

/** Narration streams as is; the question is split off only once the turn is complete. */
function turnParts(data: ThreadData, turn: TutorItem): { body: string; question: string | null } {
  if (!turn.done) {
    return { body: turn.text.trim(), question: null };
  }
  const split = splitQuestion(turn.text);
  const lastId = turn.figureIds.at(-1);
  const fallback = lastId === undefined ? undefined : data.figures[lastId]?.spec.question?.text;
  return { body: split.body, question: split.question ?? fallback ?? null };
}

function meEntry(item: LearnerItem, past: boolean): MeEntry {
  return { kind: "me", key: item.id, text: item.text, role: item.role, past };
}

function toEntry(data: ThreadData, item: ThreadItem, past: boolean, last: boolean): CardEntry {
  if (item.kind === "learner") {
    return meEntry(item, past);
  }
  const parts = turnParts(data, item);
  return {
    kind: "say",
    key: item.id,
    text: parts.body,
    question: parts.question,
    streaming: !item.done,
    notes: item.notes,
    memory: item.memory,
    past,
    open: last && item.done && parts.question !== null,
  };
}

/** Within a card every entry but the last goes quiet; in older cards the learner's words do too. */
function toCard(data: ThreadData, draft: Draft, current: boolean): SceneCard {
  const lastIndex = draft.items.length - 1;
  const entries = draft.items.map((item, index) => {
    const past = index < lastIndex || (!current && item.kind === "learner");
    return toEntry(data, item, past, current && index === lastIndex);
  });
  const lead = draft.lead === null ? null : meEntry(draft.lead, lastIndex >= 0 || !current);
  return {
    kind: "card",
    key: draft.key,
    figures: [...draft.figures],
    from: draft.from,
    lead,
    entries,
    current,
  };
}

/** Waiting for the tutor: the learner spoke last, or the tutor turn has no content yet. */
function isAwaitingTutor(items: readonly ThreadItem[]): boolean {
  const last = items.at(-1);
  if (last === undefined) {
    return false;
  }
  if (last.kind === "learner") {
    return true;
  }
  return !last.done && last.text === "" && last.figureIds.length === 0;
}

const THINKING: ThinkingBlock = { kind: "thinking", key: "thinking" };

/**
 * Builds the column: one card per idea. A figure of the same idea transforms the card in place,
 * a new idea opens a new card, and a question about an older figure opens a linked branch while
 * the thread itself stays linear.
 */
export function threadColumn(data: ThreadData): readonly ColumnBlock[] {
  const layout: Layout = { data, prompts: [], drafts: [], owner: new Map() };
  for (const item of data.items) {
    if (item.kind === "learner") {
      placeLearner(layout, item);
    } else {
      placeTutor(layout, item);
    }
  }
  const lastIndex = layout.drafts.length - 1;
  const blocks: ColumnBlock[] = [
    ...layout.prompts.map((item): PromptBlock => ({
      kind: "prompt",
      key: item.id,
      text: item.text,
    })),
    ...layout.drafts.map((draft, index) => toCard(data, draft, index === lastIndex)),
  ];
  return isAwaitingTutor(data.items) ? [...blocks, THINKING] : blocks;
}

export function cardsOf(blocks: readonly ColumnBlock[]): readonly SceneCard[] {
  return blocks.filter((block): block is SceneCard => block.kind === "card");
}

/** The question waiting for an answer, and the figure the answer is about. */
export interface OpenQuestion {
  readonly cardKey: string;
  readonly momentId: string | null;
}

export function openQuestion(blocks: readonly ColumnBlock[]): OpenQuestion | null {
  const card = cardsOf(blocks).find((candidate) => candidate.current);
  const entry = card?.entries.at(-1);
  if (card === undefined || entry?.kind !== "say" || !entry.open) {
    return null;
  }
  return {
    cardKey: card.key,
    momentId: card.figures.at(-1)?.momentId ?? card.from?.momentId ?? null,
  };
}

/** One step of a card's figure history. */
export interface FigureState {
  readonly key: string;
  readonly figure: Figure;
  readonly spec: SceneSpec;
  /** The figure's current state, which the learner can move; earlier states show as drawn. */
  readonly live: boolean;
}

export function figureStates(figures: readonly Figure[]): readonly FigureState[] {
  return figures.flatMap((figure) => {
    const past = figure.past ?? [];
    const earlier = past.map((state, index): FigureState => ({
      key: `${figure.momentId}:${String(index)}`,
      figure,
      spec: state.spec,
      live: false,
    }));
    const now: FigureState = {
      key: `${figure.momentId}:${String(past.length)}`,
      figure,
      spec: figure.spec,
      live: true,
    };
    return [...earlier, now];
  });
}

/** Index of the newest state of a figure, for jumping to it from a link or the map. */
export function latestStateOf(states: readonly FigureState[], momentId: string): number {
  return states.findLastIndex((state) => state.figure.momentId === momentId);
}
