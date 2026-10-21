import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import { waitFor } from "xstate";

import type { SessionEvent } from "../contracts";
import { createSessionStreamActor } from "../machine/sessionStreamMachine";
import type {
  SessionSnapshot,
  SessionStatus,
  SessionStreamActor,
} from "../machine/sessionStreamMachine";
import { openEventSource } from "./openEventSource";
import type { StreamOpener } from "./streamPort";

export const CONNECT_TIMEOUT_MS = 10_000;

export interface SessionStreamApi {
  /**
   * Opens the stream and resolves once it is open. Rejects if it fails or times out.
   * `lastSeq` resumes after a reload: events at or below it are not delivered again.
   */
  readonly connect: (streamUrl: string, lastSeq?: number | null) => Promise<void>;
  readonly actor: SessionStreamActor;
}

const SessionStreamContext = createContext<SessionStreamApi | null>(null);

export interface SessionStreamProviderProps {
  readonly children: ReactNode;
  /** Must be a stable reference; the subscription is re-created when it changes. */
  readonly onEvent: (event: SessionEvent) => void;
  readonly open?: StreamOpener;
}

export function SessionStreamProvider({
  children,
  onEvent,
  open = openEventSource,
}: SessionStreamProviderProps): ReactNode {
  const [actor] = useState(() => createSessionStreamActor(open));
  useEffect(() => subscribeToStream(actor, onEvent), [actor, onEvent]);
  const api = useMemo<SessionStreamApi>(
    () => ({ actor, connect: (url, lastSeq) => connectAndWait(actor, url, lastSeq) }),
    [actor],
  );
  return <SessionStreamContext value={api}>{children}</SessionStreamContext>;
}

function subscribeToStream(
  actor: SessionStreamActor,
  onEvent: (event: SessionEvent) => void,
): () => void {
  actor.start();
  const subscription = actor.on("sessionEvent", (emitted) => {
    onEvent(emitted.event);
  });
  return () => {
    subscription.unsubscribe();
    // Closes the EventSource; the actor itself stays usable for StrictMode re-mounts.
    actor.send({ type: "DISCONNECT" });
  };
}

async function connectAndWait(
  actor: SessionStreamActor,
  url: string,
  lastSeq: number | null = null,
): Promise<void> {
  actor.send({ type: "CONNECT", url, lastSeq });
  const snapshot = await waitFor(
    actor,
    (current) => current.matches({ streaming: "open" }) || current.matches("failed"),
    { timeout: CONNECT_TIMEOUT_MS },
  );
  if (snapshot.matches("failed")) {
    throw new Error("Session stream failed before opening");
  }
}

export function useSessionStream(): SessionStreamApi {
  const api = useContext(SessionStreamContext);
  if (api === null) {
    throw new Error("useSessionStream must be used inside SessionStreamProvider");
  }
  return api;
}

function statusOf(snapshot: SessionSnapshot): SessionStatus {
  if (snapshot.matches({ streaming: "open" })) return "open";
  if (snapshot.matches({ streaming: "connecting" })) return "connecting";
  if (snapshot.matches("reconnecting")) return "reconnecting";
  if (snapshot.matches("failed")) return "failed";
  return "idle";
}

export function useStreamStatus(): SessionStatus {
  const { actor } = useSessionStream();
  const snapshot = useSyncExternalStore(
    (onChange) => {
      const subscription = actor.subscribe(onChange);
      return () => {
        subscription.unsubscribe();
      };
    },
    () => actor.getSnapshot(),
  );
  return statusOf(snapshot);
}
