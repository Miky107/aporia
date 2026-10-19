import { expect } from "vitest";

// Drizzle wraps driver errors ("Failed query: ...") and keeps the PostgreSQL
// message in `cause`, so assertions must look at the whole chain.
export function errorChainMessage(error: unknown): string {
  const messages: string[] = [];
  let current: unknown = error;
  while (current instanceof Error) {
    messages.push(current.message);
    current = current.cause;
  }
  return messages.join("\n");
}

export async function expectDbError(work: PromiseLike<unknown>, pattern: RegExp): Promise<void> {
  let caught: unknown = undefined;
  let failed = false;
  try {
    await work;
  } catch (error) {
    failed = true;
    caught = error;
  }
  expect(failed, "expected the query to fail").toBe(true);
  expect(errorChainMessage(caught)).toMatch(pattern);
}
