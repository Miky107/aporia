import {
  createFunnelObserver,
  type FunnelInstruments,
} from "../application/funnel/funnel-observer.js";
import type { AppServices } from "../application/services.js";
import type { Logger } from "../ports/observability.js";
import type { Clock } from "../ports/runtime.js";
import type { SessionPublisher } from "../ports/session-stream.js";

export interface FunnelDeps {
  /** The publisher that delivers events to subscribers; the funnel observes before it forwards. */
  readonly forward: SessionPublisher;
  /** Instruments declared once by `declareAporiaMetrics`. */
  readonly metrics: FunnelInstruments;
  readonly clock: Clock;
  readonly logger: Logger;
}

export interface FunnelComposition {
  /** Use in place of `forward` so every session event is observed. */
  readonly publisher: SessionPublisher;
  /** Wraps the services the routes call, so thread creation and session start reach the observer with the owner id. */
  readonly decorate: (services: AppServices) => AppServices;
}

/**
 * Wires the activation funnel into the composition root. Learner identity is known only where services are called,
 * never on the event stream, so thread creation and session start are observed by decorating those services.
 */
export function composeFunnel(deps: FunnelDeps): FunnelComposition {
  const observer = createFunnelObserver({ metrics: deps.metrics, logger: deps.logger });

  return {
    publisher: {
      publish(sessionId, event) {
        observer.observe({ kind: "session.event", sessionId, event, at: deps.clock.now() });
        deps.forward.publish(sessionId, event);
      },
    },
    decorate(services) {
      return {
        ...services,
        threads: {
          ...services.threads,
          async create(input) {
            const thread = await services.threads.create(input);
            observer.observe({
              kind: "thread.created",
              learnerKey: thread.ownerId,
              threadId: thread.id,
              at: thread.createdAt,
            });
            return thread;
          },
        },
        sessions: {
          ...services.sessions,
          async start(ownerId, threadId) {
            const session = await services.sessions.start(ownerId, threadId);
            observer.observe({
              kind: "session.started",
              learnerKey: session.ownerId,
              threadId: session.threadId,
              sessionId: session.id,
              at: session.createdAt,
            });
            return session;
          },
        },
      };
    },
  };
}
