import type { ReactNode } from "react";

export interface NarrationProps {
  readonly text: string;
  /** Shows a caret while the tutor is still writing this passage. */
  readonly streaming: boolean;
}

export function Narration({ text, streaming }: NarrationProps): ReactNode {
  if (text === "" && !streaming) {
    return null;
  }
  return (
    <p className="narration">
      {text}
      {streaming ? <span className="caret" aria-hidden="true" /> : null}
    </p>
  );
}
