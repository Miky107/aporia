import type { Tracer } from "../ports/observability.js";
import type { Ports } from "../ports/runtime.js";
import { createAccountService, type AccountService } from "./account-service.js";
import { createEmitter } from "./emitter.js";
import { createMomentService, type MomentService } from "./moment-service.js";
import { createNotebookService, type NotebookService } from "./notebook-service.js";
import { createPlaceholderTutor } from "./placeholder-tutor.js";
import { createSessionService, type SessionService } from "./session-service.js";
import { createSettingsService, type SettingsService } from "./settings-service.js";
import { createThreadService, type ThreadService } from "./thread-service.js";
import { createTurnService, type TurnService } from "./turn-service.js";

export interface AppServices {
  readonly threads: ThreadService;
  readonly sessions: SessionService;
  readonly turns: TurnService;
  readonly moments: MomentService;
  readonly notebook: NotebookService;
  readonly account: AccountService;
  readonly settings: SettingsService;
}

export interface ServicesDeps {
  readonly ports: Ports;
  readonly tracer: Tracer;
}

/** Wires application services. Pure composition; no I/O happens here. */
export function createServices({ ports, tracer }: ServicesDeps): AppServices {
  const emitter = createEmitter(ports);
  const threads = createThreadService(ports);
  const sessions = createSessionService({ ports, threads });
  const tutor = createPlaceholderTutor(ports, emitter);
  return {
    threads,
    sessions,
    turns: createTurnService({ ports, sessions, threads, emitter, tutor, tracer }),
    moments: createMomentService({ ports, sessions, emitter }),
    notebook: createNotebookService({ ports, threads }),
    account: createAccountService(),
    settings: createSettingsService(),
  };
}
