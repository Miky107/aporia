import { useEffect, useRef } from "react";
import type { RefObject } from "react";

import { matchesQuery, REDUCED_MOTION_QUERY } from "../../design-system/mediaQueries";
import type { ColumnBlock } from "../thread/threadScenes";

/** How close to the bottom, in px, still counts as following the conversation while the tutor writes. */
const FOLLOW_SLACK = 160;

function lastEntryKey(block: ColumnBlock | undefined): string {
  if (block?.kind !== "card") {
    return "";
  }
  return block.entries.at(-1)?.key ?? "";
}

function behavior(): ScrollBehavior {
  return matchesQuery(REDUCED_MOTION_QUERY) ? "auto" : "smooth";
}

function nearBottom(): boolean {
  return (
    window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - FOLLOW_SLACK
  );
}

/**
 * Keeps what just happened in view without yanking the reader: a new card scrolls to its top, so the new idea is read
 * from its title; a new entry or the thinking line comes into view at the bottom; streaming text is followed only while
 * the learner is already at the bottom.
 */
export function useColumnReveal(
  blocks: readonly ColumnBlock[],
  end: RefObject<HTMLElement | null>,
): void {
  const last = blocks.at(-1);
  const lastCard = blocks.findLast((block) => block.kind === "card");
  const cardKey = lastCard?.key ?? "";
  const step = `${String(blocks.length)}|${last?.key ?? ""}|${lastEntryKey(last)}`;
  const seenCard = useRef(cardKey);

  useEffect(() => {
    if (cardKey !== seenCard.current && cardKey !== "") {
      seenCard.current = cardKey;
      document
        .querySelector<HTMLElement>(`[data-card="${cardKey}"]`)
        ?.scrollIntoView({ block: "start", behavior: behavior() });
      return;
    }
    end.current?.scrollIntoView({ block: "end", behavior: behavior() });
  }, [step, cardKey, end]);

  const text = last?.kind === "card" ? last.entries.at(-1) : undefined;
  const length = text?.kind === "say" ? text.text.length : 0;
  useEffect(() => {
    if (length > 0 && nearBottom()) {
      end.current?.scrollIntoView({ block: "end", behavior: "auto" });
    }
  }, [length, end]);
}
