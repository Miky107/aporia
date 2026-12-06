// The helpers every smoke check shares: a failed check, a call with a deadline, and a call that must succeed.
import type { Client } from "@modelcontextprotocol/client";

export const DEADLINE_MS = 15_000;

export type ToolReply = Awaited<ReturnType<Client["callTool"]>>;

export function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`smoke check failed: ${message}`);
}

/** Fails with the label when the work does not settle before the deadline. */
export async function within<T>(label: string, work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timed out after ${String(DEADLINE_MS)} ms: ${label}`));
    }, DEADLINE_MS);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

export const textOf = (reply: ToolReply): string =>
  reply.content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n");

export function recordOf(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null)
    throw new Error(`smoke check failed: ${label} is not an object`);
  return value as Record<string, unknown>;
}

export async function call(
  client: Client,
  label: string,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolReply> {
  return within(`${label} ${name}`, client.callTool({ name, arguments: args }));
}

/** A call that must succeed; returns its structured content. */
export async function succeed(
  client: Client,
  label: string,
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const reply = await call(client, label, name, args);
  check(reply.isError !== true, `${label} ${name} failed: ${textOf(reply)}`);
  return recordOf(reply.structuredContent, `${label} ${name} structured content`);
}
