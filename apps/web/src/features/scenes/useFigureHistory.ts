import { useCallback, useEffect, useMemo, useState } from "react";
import type { RefObject } from "react";

import { figureStates, latestStateOf } from "../thread/threadScenes";
import type { FigureState } from "../thread/threadScenes";
import type { Figure } from "../thread/threadTypes";
import { SHOW_FIGURE_EVENT } from "./sceneAnchor";

/** A step the learner chose, remembered against the history length it was chosen in. */
interface Choice {
  readonly at: number;
  readonly count: number;
}

export interface FigureHistory {
  readonly states: readonly FigureState[];
  /** The state on stage. */
  readonly index: number;
  readonly select: (index: number) => void;
}

/**
 * A card's figure states and the one on stage: the newest, unless the learner stepped back. A new state brings the stage
 * forward again, so the figure the tutor is talking about is always the one in view. A link or the map can ask the card
 * to show one figure's newest state.
 */
export function useFigureHistory(
  figures: readonly Figure[],
  card: RefObject<HTMLElement | null>,
): FigureHistory {
  const states = useMemo(() => figureStates(figures), [figures]);
  const [choice, setChoice] = useState<Choice | null>(null);
  const count = states.length;
  const index = choice !== null && choice.count === count ? choice.at : count - 1;

  const select = useCallback(
    (at: number) => {
      setChoice({ at, count });
    },
    [count],
  );

  useEffect(() => {
    const element = card.current;
    if (element === null) {
      return undefined;
    }
    const onShow = (event: Event): void => {
      const at = latestStateOf(states, (event as CustomEvent<string>).detail);
      if (at >= 0) {
        setChoice({ at, count: states.length });
      }
    };
    element.addEventListener(SHOW_FIGURE_EVENT, onShow);
    return () => {
      element.removeEventListener(SHOW_FIGURE_EVENT, onShow);
    };
  }, [card, states]);

  return { states, index, select };
}
