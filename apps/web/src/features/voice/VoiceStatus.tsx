// Status line for the voice session (SPEC-16, ADR-022). Mounted above the composer box.
import type { ReactNode } from "react";

import type { MessageKey } from "../../i18n/en";
import { t } from "../../i18n/t";
import type { VoiceErrorReason } from "./ports";
import type { VoicePhase } from "./voiceMachine";

export interface VoiceStatusProps {
  readonly phase: VoicePhase;
  readonly hearing: boolean;
  readonly error: VoiceErrorReason | null;
}

const PHASE_KEY: Record<VoicePhase, MessageKey> = {
  idle: "voice.phase.idle",
  listening: "voice.phase.listening",
  transcribing: "voice.phase.transcribing",
  awaitingTutor: "voice.phase.awaitingTutor",
  speaking: "voice.phase.speaking",
  failed: "voice.phase.failed",
};

const ERROR_KEY: Record<VoiceErrorReason, MessageKey> = {
  denied: "voice.error.denied",
  unsupported: "voice.error.unsupported",
  unavailable: "voice.error.unavailable",
  timeout: "voice.error.timeout",
  rejected: "voice.error.rejected",
  limited: "voice.error.limited",
};

export function VoiceStatus({ phase, hearing, error }: VoiceStatusProps): ReactNode {
  return (
    <div className="voice-status" data-hearing={hearing}>
      <p role="status" aria-live="polite">
        {hearing ? t("voice.phase.hearing") : t(PHASE_KEY[phase])}
      </p>
      {error === null ? null : <p role="alert">{t(ERROR_KEY[error])}</p>}
    </div>
  );
}
