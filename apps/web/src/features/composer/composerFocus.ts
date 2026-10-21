import { threadStore } from "../thread/threadStore";

export const COMPOSER_INPUT_ID = "composer-input";

/** Moves focus to the composer's message box, if it is mounted. */
export function focusComposer(): void {
  document.getElementById(COMPOSER_INPUT_ID)?.focus();
}

/** Makes the next message about a figure, then hands focus to the composer. */
export function askFrom(momentId: string): void {
  threadStore.getState().setAskFrom(momentId);
  focusComposer();
}
