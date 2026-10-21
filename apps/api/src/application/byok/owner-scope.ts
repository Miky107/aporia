import { AsyncLocalStorage } from "node:async_hooks";

/**
 * The person on whose behalf the current async flow runs: the signed-in principal of a request, or the owner of a
 * background job. The model runtime reads it to route that person's tasks with their own keys. Work started inside
 * the scope (a turn that outlives its request, for instance) inherits it.
 */
const scope = new AsyncLocalStorage<string>();

export function runAsOwner<T>(ownerId: string, fn: () => T): T {
  return scope.run(ownerId, fn);
}

export function currentOwner(): string | undefined {
  return scope.getStore();
}
