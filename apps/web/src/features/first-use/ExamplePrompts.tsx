import type { ReactNode } from "react";

import { t } from "../../i18n/t";
import type { MessageKey } from "../../i18n/en";

const EXAMPLE_KEYS: readonly MessageKey[] = [
  "first.examples.0",
  "first.examples.1",
  "first.examples.2",
];

/** Plain-text examples. They are not buttons: the learner copies or says them. */
export function ExamplePrompts(): ReactNode {
  return (
    <ul className="example-prompts" aria-label={t("first.examples.label")}>
      {EXAMPLE_KEYS.map((key) => (
        <li key={key}>{t(key)}</li>
      ))}
    </ul>
  );
}
