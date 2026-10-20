/** Child values of an array or object; strings carry their key, everything else is `undefined`-keyed. */
function childrenOf(value: unknown): (readonly [string | undefined, unknown])[] {
  if (Array.isArray(value)) return (value as unknown[]).map((item) => [undefined, item] as const);
  if (typeof value === "object" && value !== null) return Object.entries(value).map(([key, child]) => [key, child] as const);
  return [];
}

/** Single iterative pass over every string value together with the object key that holds it. */
export function walkKeyedStrings(root: unknown, visit: (key: string, text: string) => void): void {
  const stack: unknown[] = [root];
  for (let value = stack.pop(); value !== undefined; value = stack.pop()) {
    for (const [key, child] of childrenOf(value)) {
      if (typeof child === "string" && key !== undefined) visit(key, child);
      else stack.push(child);
    }
  }
}
