import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { t } from "../i18n/t";
import type { MessageKey } from "../i18n/en";
import type { SessionStatus } from "../features/session/machine/sessionStreamMachine";
import { useStreamStatus } from "../features/session/stream/SessionStreamProvider";

const STATUS_MESSAGE: Partial<Record<SessionStatus, MessageKey>> = {
  connecting: "status.connecting",
  reconnecting: "status.reconnecting",
  failed: "status.failed",
};

/** A blip shorter than this is not worth the learner's attention. */
const QUIET_MS = 1500;

/** A transient status (connecting, reconnecting) only shows once it lasts; recovery and failure show at once. */
function useSettledStatus(status: SessionStatus): SessionStatus {
  const [settled, setSettled] = useState<SessionStatus>(status);
  useEffect(() => {
    const transient = status === "connecting" || status === "reconnecting";
    const timer = window.setTimeout(
      () => {
        setSettled(status);
      },
      transient ? QUIET_MS : 0,
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [status]);
  return settled;
}

/**
 * Announces stream problems that last. Silent while the stream is open or idle and during brief reconnects;
 * a waiting state is a small dot with a short line, and only a failure reads as a notice.
 */
export function ConnectionStatus(): ReactNode {
  const status = useSettledStatus(useStreamStatus());
  const key = STATUS_MESSAGE[status];
  return (
    <p role="status" className="connection-status" data-status={key ? status : undefined}>
      {key ? t(key) : ""}
    </p>
  );
}
