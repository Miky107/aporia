export type ChatItem =
  | { readonly kind: "user"; readonly id: string; readonly text: string }
  | { readonly kind: "tutor"; readonly id: string; readonly turnId: string; readonly text: string }
  | {
      readonly kind: "moment";
      readonly id: string;
      readonly momentId: string;
      readonly figNumber: number;
      readonly title: string;
    };

export interface MomentCardInput {
  readonly momentId: string;
  readonly figNumber: number;
  readonly title: string;
}

/** Items are append-only, so the length gives a stable, unique id. */
function nextId(items: readonly ChatItem[]): string {
  return `chat-${String(items.length + 1)}`;
}

export function appendUserMessage(items: readonly ChatItem[], text: string): readonly ChatItem[] {
  return [...items, { kind: "user", id: nextId(items), text }];
}

const SENTENCE_END = /[.!?…]["')\]]?$/u;
const STARTS_WITH_LETTER = /^\p{L}/u;

/**
 * The tutor streams one closed sentence per delta with no trailing whitespace. A sentence that follows a finished one
 * gets a separating space when it starts with a letter; digits, punctuation and mid-sentence chunks are joined as is.
 */
export function joinDelta(previous: string, text: string): string {
  const needsSpace = SENTENCE_END.test(previous) && STARTS_WITH_LETTER.test(text);
  return needsSpace ? `${previous} ${text}` : previous + text;
}

/** Consecutive deltas of the same turn are merged into one tutor message. */
export function appendTutorDelta(
  items: readonly ChatItem[],
  turnId: string,
  text: string,
): readonly ChatItem[] {
  const last = items.at(-1);
  if (last?.kind === "tutor" && last.turnId === turnId) {
    return [...items.slice(0, -1), { ...last, text: joinDelta(last.text, text) }];
  }
  return [...items, { kind: "tutor", id: nextId(items), turnId, text }];
}

/** Adds a figure card once per moment; a repeated moment.created is a no-op. */
export function addMomentCard(
  items: readonly ChatItem[],
  card: MomentCardInput,
): readonly ChatItem[] {
  const exists = items.some((item) => item.kind === "moment" && item.momentId === card.momentId);
  if (exists) {
    return items;
  }
  return [...items, { kind: "moment", id: nextId(items), ...card }];
}
