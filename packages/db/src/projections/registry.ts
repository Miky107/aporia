import {
  linkConfirmedHandler,
  linkRejectedHandler,
  linkSuggestedHandler,
} from "./handlers/concept-links";
import { evidenceHandler } from "./handlers/evidence";
import { graphLinkedHandler } from "./handlers/graph-linked";
import {
  interpretationHandler,
  misconceptionHandler,
  momentCreatedHandler,
} from "./handlers/graph-nodes";
import { pinHandler, unpinHandler } from "./handlers/pins";
import { tickHandler } from "./handlers/tick";
import type { EventHandler } from "./types";

// Declarative registry: adding an event type to the projection is one line here. Event types without a
// handler (e.g. moment.patch, turn.user) are projected as no-ops, which still advances the cursor.
const HANDLERS: readonly EventHandler[] = [
  interpretationHandler,
  misconceptionHandler,
  evidenceHandler,
  momentCreatedHandler,
  pinHandler,
  unpinHandler,
  graphLinkedHandler,
  tickHandler,
  linkSuggestedHandler,
  linkConfirmedHandler,
  linkRejectedHandler,
];

export type HandlerRegistry = ReadonlyMap<string, EventHandler>;

export function createRegistry(handlers: readonly EventHandler[] = HANDLERS): HandlerRegistry {
  return new Map(handlers.map((handler) => [handler.type, handler]));
}

export const defaultRegistry: HandlerRegistry = createRegistry();
