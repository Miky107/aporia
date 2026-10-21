import type { ReactNode } from "react";

import type { MessageKey } from "../../i18n/en";
import { t } from "../../i18n/t";

const EXAMPLE_KEYS: readonly MessageKey[] = [
  "first.examples.0",
  "first.examples.1",
  "first.examples.2",
];

export interface ExamplePromptsProps {
  /** Sends the example as the learner's first message. */
  readonly onPick: (text: string) => void;
}

/** A small arrow turning into the line: "start from here". Decorative. */
function StartIcon(): ReactNode {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 5v6a4 4 0 0 0 4 4h10M15 11l4 4-4 4" />
    </svg>
  );
}

/** Three quiet starting points under the composer; each sends itself with one click. */
export function ExamplePrompts({ onPick }: ExamplePromptsProps): ReactNode {
  return (
    <ul className="examples" aria-label={t("first.examples.label")}>
      {EXAMPLE_KEYS.map((key) => {
        const text = t(key);
        return (
          <li key={key}>
            <button
              type="button"
              className="examples__item"
              onClick={() => {
                onPick(text);
              }}
            >
              <StartIcon />
              <span>{text}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
