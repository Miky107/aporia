// Locating values inside a spec, so validation problems can name a JSON path (`primitives[2].from.x`).

type Visit = (value: unknown, path: string) => boolean;

const join = (path: string, key: string | number): string =>
  typeof key === "number" ? `${path}[${String(key)}]` : path === "" ? key : `${path}.${key}`;

/** Depth-first search; returns the path of the first value `match` accepts. */
export function findPath(value: unknown, match: Visit, path = ""): string | undefined {
  if (match(value, path)) return path;
  if (value === null || typeof value !== "object") return undefined;
  const entries: [string | number, unknown][] = Array.isArray(value)
    ? value.map((v, i) => [i, v])
    : Object.entries(value as Record<string, unknown>);
  for (const [key, child] of entries) {
    const found = findPath(child, match, join(path, key));
    if (found !== undefined) return found;
  }
  return undefined;
}

const LEADING_PATH = /^((?:[A-Za-z_][\w-]*|\[\d+\])(?:\[\d+\]|\.\d+|\.[A-Za-z_][\w-]*)*)?: /;
const QUOTED = /['"]\$?([^'"]+)['"]/g;
const NAMED = /\b(?:primitive|readout|param|control|node|id)\s+\$?([A-Za-z_][\w-]*)/g;

/** Tokens a message names: quoted words, and ids after "primitive", "param"… */
function tokensOf(message: string): string[] {
  const quoted = [...message.matchAll(QUOTED)].map((m) => m[1] ?? "");
  const named = [...message.matchAll(NAMED)].map((m) => m[1] ?? "");
  return [...quoted, ...named].filter((t) => t.length > 0);
}

const mentions =
  (token: string) =>
  (value: unknown, path: string): boolean => {
    if (path === "") return false;
    if (typeof value === "string") return value === token || value.includes(`$${token}`);
    const id = (value as { id?: unknown } | null)?.id;
    return typeof value === "object" && id === token;
  };

/** A path in one notation: `edges.0.to` becomes `edges[0].to`. */
export const canonicalPath = (path: string): string => path.replace(/\.(\d+)(?=\.|\[|$)/g, "[$1]");

/** The path a problem message refers to: its leading path, else where its named tokens appear. */
export function pathOf(spec: unknown, message: string): string | undefined {
  const leading = LEADING_PATH.exec(message);
  if (leading) return leading[1] === undefined ? "$" : canonicalPath(leading[1]);
  for (const token of tokensOf(message)) {
    const found = findPath(spec, mentions(token));
    if (found !== undefined) return found;
  }
  return undefined;
}

/** The message without its leading path, when it has one. */
export const withoutLeadingPath = (message: string): string => {
  const leading = LEADING_PATH.exec(message);
  return leading ? message.slice(leading[0].length) : message;
};
