// Toggle for the voice session (SPEC-16, ADR-022). Mounted in the composer; styled by composer.css.
import type { ReactNode } from "react";

import { MicIcon } from "../../design-system/icons";
import { t } from "../../i18n/t";
import type { VoicePhase } from "./voiceMachine";

export interface MicButtonProps {
  readonly phase: VoicePhase;
  readonly onStart: () => void;
  readonly onStop: () => void;
}

/** A failed session can be restarted, so only idle and failed show the start action. */
export function isVoiceLive(phase: VoicePhase): boolean {
  return phase !== "idle" && phase !== "failed";
}

export function MicButton({ phase, onStart, onStop }: MicButtonProps): ReactNode {
  const live = isVoiceLive(phase);
  return (
    <button
      type="button"
      className="composer__mic"
      aria-pressed={live}
      onClick={live ? onStop : onStart}
    >
      <MicIcon />
      <span className="visually-hidden">{live ? t("voice.stop") : t("voice.start")}</span>
    </button>
  );
}
