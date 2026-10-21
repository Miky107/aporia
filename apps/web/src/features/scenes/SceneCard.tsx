import { memo, useId, useRef } from "react";
import type { ReactNode } from "react";

import type { CardEntry, SceneCard as SceneCardBlock } from "../thread/threadScenes";
import { FigureStage } from "./FigureStage";
import { FromLink } from "./FromLink";
import { MeBubble } from "./MeBubble";
import { sameCard } from "./sameCard";
import { sceneAnchorId } from "./sceneAnchor";
import { TutorTurn } from "./TutorTurn";
import { useFigureHistory } from "./useFigureHistory";

export interface SceneCardProps {
  readonly card: SceneCardBlock;
}

function cardClass(card: SceneCardBlock): string {
  const classes = ["scene"];
  if (card.figures.length === 0) classes.push("scene--talk");
  if (card.figures.some((figure) => figure.pinned)) classes.push("scene--pinned");
  if (card.current) classes.push("scene--current");
  return classes.join(" ");
}

/**
 * One idea: its figure, transformed in place while the idea is the same, and the exchange about it underneath. A card
 * that branched from an earlier figure links back to it; a card with no figure is the tutor talking.
 */
function SceneCardView({ card }: SceneCardProps): ReactNode {
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();
  const history = useFigureHistory(card.figures, ref);
  const shown = history.states[history.index]?.figure;
  const first = card.figures[0];
  return (
    <article
      ref={ref}
      id={first === undefined ? undefined : sceneAnchorId(first.momentId)}
      data-card={card.key}
      data-moments={card.figures.map((figure) => figure.momentId).join(" ") || undefined}
      className={cardClass(card)}
      tabIndex={-1}
      aria-labelledby={shown === undefined ? undefined : titleId}
    >
      {card.from !== null ? <FromLink figure={card.from} /> : null}
      {card.lead !== null ? (
        <MeBubble text={card.lead.text} role={card.lead.role} past={card.lead.past} />
      ) : null}
      {shown !== undefined ? (
        <h2 id={titleId} className="scene__title">
          {shown.title}
        </h2>
      ) : null}
      {shown !== undefined ? <FigureStage frameKey={card.key} history={history} /> : null}
      {card.entries.length > 0 ? (
        <div className="scene__talk">{card.entries.map(renderEntry)}</div>
      ) : null}
    </article>
  );
}

function renderEntry(entry: CardEntry): ReactNode {
  return entry.kind === "say" ? (
    <TutorTurn key={entry.key} entry={entry} />
  ) : (
    <MeBubble key={entry.key} text={entry.text} role={entry.role} past={entry.past} />
  );
}

/** Memoized: while one card streams, the rest of the column does not re-render. */
export const SceneCard = memo(SceneCardView, (prev, next) => sameCard(prev.card, next.card));
