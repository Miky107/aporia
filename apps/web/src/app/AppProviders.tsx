import type { ReactNode } from "react";

import { applySessionEvent } from "../features/session/applySessionEvent";
import { SessionStreamProvider } from "../features/session/stream/SessionStreamProvider";

export interface AppProvidersProps {
  readonly children: ReactNode;
}

/** Wires the session stream into the view stores. */
export function AppProviders({ children }: AppProvidersProps): ReactNode {
  return <SessionStreamProvider onEvent={applySessionEvent}>{children}</SessionStreamProvider>;
}
