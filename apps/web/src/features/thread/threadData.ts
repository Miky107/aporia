import type { Moment } from "../session/contracts";
import { INITIAL_CURSOR } from "../moments/momentPatches";
import type {
  Figure,
  FigureReason,
  LearnerInput,
  ThreadData,
  ThreadItem,
  TutorItem,
} from "./threadTypes";

export const EMPTY_THREAD: ThreadData = {
  title: "",
  items: [],
  figures: {},
  figureOrder: [],
  lastSeq: null,
};

/** Items are append-only, so the length gives a stable, unique id within a thread. */
export function nextItemId(prefix: string, items: readonly ThreadItem[]): string {
  return `${prefix}-${String(items.length + 1)}`;
}

export function appendLearnerMessage(data: ThreadData, input: LearnerInput): ThreadData {
  const text = input.text.trim();
  const item = {
    kind: "learner" as const,
    id: nextItemId("learner", data.items),
    text,
    fromMomentId: input.fromMomentId,
    role: input.role,
  };
  return {
    ...data,
    title: data.title === "" ? text : data.title,
    items: [...data.items, item],
  };
}

export function findTutor(data: ThreadData, turnId: string): TutorItem | undefined {
  return data.items.find(
    (item): item is TutorItem => item.kind === "tutor" && item.turnId === turnId,
  );
}

function emptyTutor(turnId: string): TutorItem {
  return {
    kind: "tutor",
    id: turnId,
    turnId,
    text: "",
    figureIds: [],
    done: false,
    reason: null,
    notes: [],
    memory: null,
  };
}

/** Returns the thread with the tutor turn present, appending it when first seen. */
export function ensureTutor(data: ThreadData, turnId: string): ThreadData {
  if (findTutor(data, turnId) !== undefined) {
    return data;
  }
  return { ...data, items: [...data.items, emptyTutor(turnId)] };
}

export function updateTutor(
  data: ThreadData,
  turnId: string,
  update: (turn: TutorItem) => TutorItem,
): ThreadData {
  const ensured = ensureTutor(data, turnId);
  return {
    ...ensured,
    items: ensured.items.map((item) =>
      item.kind === "tutor" && item.turnId === turnId ? update(item) : item,
    ),
  };
}

/** A repeated note is kept once. */
export function addNote(turn: TutorItem, note: TutorItem["notes"][number]): TutorItem {
  return turn.notes.includes(note) ? turn : { ...turn, notes: [...turn.notes, note] };
}

export function updateFigure(
  data: ThreadData,
  momentId: string,
  update: (figure: Figure) => Figure,
): ThreadData {
  const figure = data.figures[momentId];
  if (figure === undefined) {
    return data;
  }
  return { ...data, figures: { ...data.figures, [momentId]: update(figure) } };
}

/** Applies an update to every figure of a turn. */
export function updateTurnFigures(
  data: ThreadData,
  turnId: string,
  update: (figure: Figure) => Figure,
): ThreadData {
  const turn = findTutor(data, turnId);
  if (turn === undefined) {
    return data;
  }
  return turn.figureIds.reduce((next, id) => updateFigure(next, id, update), data);
}

export function numericParams(saved: Moment["userParams"]): Readonly<Record<string, number>> {
  const entries = Object.entries(saved).filter(
    (entry): entry is [string, number] => typeof entry[1] === "number",
  );
  return Object.fromEntries(entries);
}

export function newFigure(moment: Moment, turnId: string): Figure {
  return {
    momentId: moment.id,
    turnId,
    figNumber: moment.figNumber,
    title: moment.title,
    spec: moment.spec,
    cursor: INITIAL_CURSOR,
    status: "drawing",
    reason: null,
    parentMomentId: moment.parentMomentId ?? null,
    params: numericParams(moment.userParams),
    pinned: false,
    evidence: null,
  };
}

/** Adds a figure once and lists it under its turn. A repeated moment.created is a no-op. */
export function addFigure(data: ThreadData, figure: Figure): ThreadData {
  if (data.figures[figure.momentId] !== undefined) {
    return data;
  }
  const withTurn = updateTutor(data, figure.turnId, (turn) => ({
    ...turn,
    figureIds: [...turn.figureIds, figure.momentId],
  }));
  return {
    ...withTurn,
    figures: { ...withTurn.figures, [figure.momentId]: figure },
    figureOrder: [...withTurn.figureOrder, figure.momentId],
  };
}

/** The turn that drew the figure's current state. */
export function stateTurnOf(figure: Figure): string {
  return figure.stateTurnId ?? figure.turnId;
}

export function markUnavailable(figure: Figure, reason: FigureReason): Figure {
  return { ...figure, status: "unavailable", reason };
}

export function markReady(figure: Figure): Figure {
  return { ...figure, status: "ready", reason: null };
}
