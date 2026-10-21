import type { AgentComposition } from "./agent-backend.js";
import type { AppServices } from "../application/services.js";
import type { JobWorker } from "../ports/jobs.js";
import type { Persistence } from "../ports/persistence.js";

/** Stops the job worker and running turns first, then closes storage, which closes the pool the auth store shares. Idempotent: every call returns the same promise. */
export function closeAll(
  services: AppServices,
  persistence: Persistence,
  worker: JobWorker,
  agents: AgentComposition | undefined,
): () => Promise<void> {
  let closing: Promise<void> | undefined;
  return () => {
    closing ??= (async () => {
      await worker.stop();
      await services.runner.shutdown();
      await agents?.dispose();
      await persistence.close();
    })();
    return closing;
  };
}
