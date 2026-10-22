import { isRecord } from "../props/read.js";

const PARAM_TOKEN = /\$([A-Za-z_]\w*)/g;
const WORD = /[A-Za-z0-9_-]+/g;

/** Every string leaf of a JSON-like value. O(size). */
export function stringLeaves(value: unknown): string[] {
  const out: string[] = [];
  const stack: unknown[] = [value];
  while (stack.length > 0) {
    const item = stack.pop();
    if (typeof item === "string") out.push(item);
    else if (Array.isArray(item)) stack.push(...(item as unknown[]));
    else if (isRecord(item)) stack.push(...Object.values(item));
  }
  return out;
}

/** Names of the `$params` mentioned anywhere in a value (whole-string `$n` and `$n` inside expressions). O(size). */
export function paramsIn(value: unknown): Set<string> {
  const names = new Set<string>();
  for (const leaf of stringLeaves(value))
    for (const m of leaf.matchAll(PARAM_TOKEN)) names.add(m[1] ?? "");
  return names;
}

/** Words of every string leaf; a word equal to a primitive id is an (over-approximated) dependency on it. O(size). */
export function wordsIn(value: unknown): Set<string> {
  const words = new Set<string>();
  for (const leaf of stringLeaves(value)) for (const m of leaf.matchAll(WORD)) words.add(m[0]);
  return words;
}

/** Whether any record of a value asks to stay hidden until the answer (`reveal: true`). O(size). */
export function hasRevealItems(value: unknown): boolean {
  const stack: unknown[] = [value];
  while (stack.length > 0) {
    const item = stack.pop();
    if (Array.isArray(item)) stack.push(...(item as unknown[]));
    else if (isRecord(item)) {
      if (item["reveal"] === true) return true;
      stack.push(...Object.values(item));
    }
  }
  return false;
}
