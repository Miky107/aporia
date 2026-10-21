import { useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";

import { nextIndex } from "../../design-system/listKeys";
import { t } from "../../i18n/t";

export interface FigureStepsProps {
  readonly count: number;
  readonly index: number;
  readonly onSelect: (index: number) => void;
}

/** One dot per state of the figure; stepping back replays how the idea was built. Arrow keys move along the row. */
export function FigureSteps({ count, index, onSelect }: FigureStepsProps): ReactNode {
  const dots = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const next = nextIndex(index, count, event.key, "horizontal");
    if (next === null) {
      return;
    }
    event.preventDefault();
    onSelect(next);
    dots.current[next]?.focus();
  };

  return (
    <div role="group" className="steps" aria-label={t("scene.history")} onKeyDown={onKeyDown}>
      {Array.from({ length: count }, (_, at) => (
        <button
          key={at}
          ref={(element) => {
            dots.current[at] = element;
          }}
          type="button"
          className="steps__dot"
          aria-label={t("scene.state", { i: at + 1, total: count })}
          aria-current={at === index ? "step" : undefined}
          tabIndex={at === index ? 0 : -1}
          onClick={() => {
            onSelect(at);
          }}
        />
      ))}
    </div>
  );
}
