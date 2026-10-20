import { useState } from "react";
import type { ReactNode, SyntheticEvent } from "react";

import { Button, TextField } from "../../design-system";
import { t } from "../../i18n/t";

export interface ComposerProps {
  readonly placeholder: string;
  readonly onSubmit: (text: string) => void;
}

/**
 * Text composer. Enter submits (native form behaviour). The microphone is shown
 * but disabled until voice ships (Phase 0 scope).
 */
export function Composer({ placeholder, onSubmit }: ComposerProps): ReactNode {
  const [draft, setDraft] = useState("");

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const text = draft.trim();
    if (text.length === 0) {
      return;
    }
    onSubmit(text);
    setDraft("");
  };

  return (
    <form className="composer" onSubmit={handleSubmit}>
      <TextField
        label={t("composer.label")}
        placeholder={placeholder}
        value={draft}
        autoComplete="off"
        className="composer__field"
        onChange={(event) => {
          setDraft(event.currentTarget.value);
        }}
      />
      <Button variant="icon" disabled aria-label={t("composer.mic")} title={t("composer.mic")}>
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20">
          <path
            fill="currentColor"
            d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z"
          />
        </svg>
      </Button>
      <Button variant="primary" type="submit">
        {t("composer.send")}
      </Button>
    </form>
  );
}
