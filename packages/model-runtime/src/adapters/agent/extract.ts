const FENCED = /```[^\n]*\n([\s\S]*?)```/gu;

function parses(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * The last fenced block that parses as JSON, or the whole reply when none does. Agents wrap answers in prose and
 * fences; the runtime's lenient parser accepts what is left, and its Zod schema decides the content.
 */
export function extractJsonReply(reply: string): string {
  const blocks = [...reply.matchAll(FENCED)].map((match) => (match[1] ?? "").trim());
  return blocks.filter(parses).at(-1) ?? reply.trim();
}
