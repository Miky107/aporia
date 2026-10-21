import { cardsOf } from "./threadScenes";
import type { ColumnBlock, MeEntry, SceneCard } from "./threadScenes";
import type { EvidenceMark, Figure } from "./threadTypes";

/** Comprehension states of the map. "seen" is the default for every idea. */
export type MapState = "seen" | "practiced" | "explained" | "review";

/** One idea on the map: a card of the column that has a figure. */
export interface MapNode {
  /** The card's first figure; the map goes to its card. */
  readonly momentId: string;
  readonly figNumber: number;
  readonly title: string;
  readonly state: MapState;
  /** The learner's own words for this idea, when they answered it. */
  readonly quote: string | null;
  readonly pinned: boolean;
  /** The newest idea, where the conversation is. */
  readonly current: boolean;
}

const MARK_STATE: Readonly<Record<EvidenceMark, MapState>> = {
  practiced: "practiced",
  explained: "explained",
  review: "review",
};

/** Evidence wins over an answer alone; a tension outcome sends the idea back to review. */
export function stateOf(figure: Figure, answer: { readonly text: string } | null): MapState {
  if (figure.evidence !== null) {
    return MARK_STATE[figure.evidence];
  }
  return answer === null ? "seen" : "practiced";
}

/** The learner's latest answer in the card. */
function latestAnswer(card: SceneCard): MeEntry | null {
  const answers = [card.lead, ...card.entries].filter(
    (entry): entry is MeEntry => entry?.kind === "me" && entry.role === "answer",
  );
  return answers.at(-1) ?? null;
}

function cardNode(card: SceneCard, anchor: Figure): MapNode {
  const answer = latestAnswer(card);
  const marked = card.figures.filter((figure) => figure.evidence !== null).at(-1);
  return {
    momentId: anchor.momentId,
    figNumber: anchor.figNumber,
    title: anchor.title,
    state: stateOf(marked ?? anchor, answer),
    quote: answer?.text ?? null,
    pinned: card.figures.some((figure) => figure.pinned),
    current: false,
  };
}

/**
 * One node per idea card, in column order; the latest evidence among its figures sets the state.
 * The newest idea is the current one.
 */
export function mapNodes(blocks: readonly ColumnBlock[]): readonly MapNode[] {
  const nodes = cardsOf(blocks).flatMap((card) => {
    const anchor = card.figures[0];
    return anchor === undefined ? [] : [cardNode(card, anchor)];
  });
  return nodes.map((node, index) =>
    index === nodes.length - 1 ? { ...node, current: true } : node,
  );
}
