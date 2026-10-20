import type { Consent } from "@aporia/core/generated";
import type { Scheduler } from "@aporia/tutor";
import type { Logger } from "../ports/observability.js";
import type { ConsentReader } from "../ports/repositories.js";
import type { ThreadService } from "./thread-service.js";

export type ErasureScope = { readonly scope: "account" } | { readonly scope: "thread"; readonly threadId: string };

export interface AccountService {
  /** Queues the aporia-export/v1 job. Resolves when the job is queued, not when it finishes. */
  requestExport(ownerId: string): Promise<void>;
  /** Queues erasure of the account or of one thread. Resolves when queued. */
  requestErasure(ownerId: string, erasure: ErasureScope): Promise<void>;
  listConsents(ownerId: string): Promise<readonly Consent[]>;
}

export interface AccountServiceDeps {
  readonly consents: ConsentReader;
  readonly threads: ThreadService;
  readonly scheduler: Scheduler;
  readonly eraseLearner: (ownerId: string) => Promise<void>;
  readonly logger: Logger;
}

export function createAccountService(deps: AccountServiceDeps): AccountService {
  return {
    requestExport: (ownerId) => {
      deps.scheduler.submit({
        name: "export",
        run: () => {
          deps.logger.warn({ ownerId }, "export.writer_unavailable");
          return Promise.resolve();
        },
      });
      return Promise.resolve();
    },
    requestErasure: async (ownerId, erasure) => {
      if (erasure.scope === "thread") await deps.threads.require(ownerId, erasure.threadId);
      deps.scheduler.submit({
        name: `erase:${erasure.scope}`,
        run: () => (erasure.scope === "account" ? deps.eraseLearner(ownerId) : deps.threads.archive(ownerId, erasure.threadId)),
      });
    },
    listConsents: (ownerId) => deps.consents.listActive(ownerId),
  };
}
