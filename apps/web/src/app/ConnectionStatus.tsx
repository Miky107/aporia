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

/** Announces stream problems. Silent while the stream is open or idle. */
export function ConnectionStatus(): ReactNode {
  const status = useStreamStatus();
  const key = STATUS_MESSAGE[status];
  return <p role="status" className="connection-status">{key ? t(key) : ""}</p>;
}
