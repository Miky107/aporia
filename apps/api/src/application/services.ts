import type { Scheduler } from "@aporia/tutor";
import type { Persistence } from "../ports/persistence.js";
import type { CredentialVault } from "../ports/credential-vault.js";
import type { Logger, Tracer } from "../ports/observability.js";
import type { Clock } from "../ports/runtime.js";
import type { UrlPolicy } from "../ports/url-policy.js";
import { createAccountService, type AccountService } from "./account-service.js";
import { createMomentService, type MomentService } from "./moment-service.js";
import { createNotebookService, type NotebookService } from "./notebook-service.js";
import { createSessionService, type SessionService } from "./session-service.js";
import { createSettingsService, type SettingsService } from "./settings-service.js";
import { createThreadService, type ThreadService } from "./thread-service.js";
import { createTurnRunner, type TurnRunner } from "./turn-runner.js";
import { createTurnService, type TurnService } from "./turn-service.js";
import type { Tutor } from "@aporia/tutor";
import type { SessionPublisher } from "../ports/session-stream.js";

export interface AppServices {
  readonly threads: ThreadService;
  readonly sessions: SessionService;
  readonly turns: TurnService;
  readonly moments: MomentService;
  readonly notebook: NotebookService;
  readonly account: AccountService;
  readonly settings: SettingsService;
  readonly runner: TurnRunner;
}

export interface ServicesDeps {
  readonly persistence: Persistence;
  readonly tutor: Tutor;
  readonly publisher: SessionPublisher;
  readonly vault: CredentialVault;
  readonly urls: UrlPolicy;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly tracer: Tracer;
}

/** Wires application services. Pure composition; no I/O happens here. */
export function createServices(deps: ServicesDeps): AppServices {
  const { persistence, clock, logger } = deps;
  const scheduler: Scheduler = persistence.tutor.scheduler;
  const threads = createThreadService(persistence.threads);
  const sessions = createSessionService(persistence.sessions, threads);
  const runner = createTurnRunner({ tutor: deps.tutor, publisher: deps.publisher, logger });
  return {
    threads,
    sessions,
    runner,
    turns: createTurnService({
      turns: persistence.turns,
      events: persistence.events,
      turnIds: persistence.turnIds,
      clock,
      sessions,
      runner,
      tracer: deps.tracer,
    }),
    moments: createMomentService({ moments: persistence.moments, events: persistence.events, sessions, clock }),
    notebook: createNotebookService(persistence.moments, persistence.pins, threads),
    account: createAccountService({
      consents: persistence.consents,
      threads,
      scheduler,
      eraseLearner: (ownerId) => persistence.eraseLearner(ownerId),
      logger,
    }),
    settings: createSettingsService(deps.vault, deps.urls),
  };
}
