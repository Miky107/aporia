import { useRef } from "react";
import type { ReactNode } from "react";

import type { ColumnBlock } from "../thread/threadScenes";
import { MeBubble } from "./MeBubble";
import { SceneCard } from "./SceneCard";
import { ThinkingIndicator } from "./ThinkingIndicator";
import { useColumnReveal } from "./useColumnReveal";
import "./scenes.css";

export interface ThreadColumnProps {
  readonly blocks: readonly ColumnBlock[];
}

/** The conversation as a column of idea cards, with the learner's opening request and the thinking line. */
export function ThreadColumn({ blocks }: ThreadColumnProps): ReactNode {
  const endRef = useRef<HTMLDivElement>(null);
  useColumnReveal(blocks, endRef);
  const answered = blocks.some((block) => block.kind === "card");
  return (
    <div className="thread">
      {blocks.map((block) => renderBlock(block, answered))}
      <div ref={endRef} className="thread__end" aria-hidden="true" />
    </div>
  );
}

function renderBlock(block: ColumnBlock, answered: boolean): ReactNode {
  switch (block.kind) {
    case "card":
      return <SceneCard key={block.key} card={block} />;
    case "prompt":
      return <MeBubble key={block.key} text={block.text} role="message" past={answered} />;
    case "thinking":
      return <ThinkingIndicator key={block.key} />;
  }
}
