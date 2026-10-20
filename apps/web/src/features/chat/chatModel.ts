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

/** Consecutive deltas of the same turn are merged into one tutor message. */
export function appendTutorDelta(
  items: readonly ChatItem[],
  turnId: string,
  text: string,
): readonly ChatItem[] {
  const last = items.at(-1);
  if (last?.kind === "tutor" && last.turnId === turnId) {
    return [...items.slice(0, -1), { ...last, text: last.text + text }];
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
