// One log line per request, redacted: ids and small values as they are, a spec or patch as its top-level keys, record
// entries as their kinds, text cut at 80 characters, quotes never. Nothing here reads the store.

/** Longest text kept from any argument. */
export const MAX_TEXT = 80;

/** Arguments summarised as their keys only (they can be large or carry the person's words). */
const KEYS_ONLY: ReadonlySet<string> = new Set(["spec", "patch", "readouts", "trail"]);
/** Arguments never logged, not even cut. */
const SECRET: ReadonlySet<string> = new Set(["quote", "data", "path"]);

const cut = (text: string, max = MAX_TEXT): string =>
  text.length <= max ? text : `${text.slice(0, max - 1)}…`;

const keysOf = (value: unknown): string =>
  value !== null && typeof value === "object" ? `{${Object.keys(value).join(",")}}` : "…";

const kindsOf = (value: unknown): string =>
  Array.isArray(value)
    ? `[${value
        .map((e: unknown) => {
          const kind =
            e !== null && typeof e === "object" ? (e as { kind?: unknown }).kind : undefined;
          return typeof kind === "string" ? kind : "?";
        })
        .join(",")}]`
    : keysOf(value);

/** How one value prints, by its type. */
const BY_TYPE: Readonly<Record<string, (v: unknown) => string>> = {
  string: (v) => JSON.stringify(cut(v as string)),
  number: (v) => String(v),
  boolean: (v) => String(v),
  object: (v) => (Array.isArray(v) ? `[${String(v.length)}]` : keysOf(v)),
};

/** One argument as a short token. O(size of the value's top level). */
function valueOf(key: string, value: unknown): string {
  if (KEYS_ONLY.has(key)) return keysOf(value);
  if (key === "entries") return kindsOf(value);
  return (BY_TYPE[typeof value] ?? String)(value);
}

/** The arguments of a call as `key=value` tokens, redacted. O(arguments). */
export function argsSummary(args: unknown): string {
  if (args === null || typeof args !== "object") return "";
  return Object.entries(args)
    .filter(([key]) => !SECRET.has(key))
    .map(([key, value]) => `${key}=${valueOf(key, value)}`)
    .join(" ");
}

export interface RequestLine {
  readonly at: string;
  readonly client: string;
  readonly method: string;
  readonly name?: string;
  readonly args?: unknown;
  readonly isError?: boolean;
  readonly ms?: number;
}

/** The log line of one request: time, client, method, name, arguments, outcome and duration. */
export function requestLine(r: RequestLine): string {
  return [
    r.at,
    r.client,
    r.method,
    r.name ?? "",
    argsSummary(r.args),
    r.isError === undefined ? "" : r.isError ? "error" : "ok",
    r.ms === undefined ? "" : `${String(Math.round(r.ms))}ms`,
  ]
    .filter((part) => part !== "")
    .join(" ");
}

/** The log line of a view diagnostic: `view <event> <detail>`, the detail cut at 300 characters. */
export const viewLine = (at: string, client: string, event: string, detail: string): string =>
  [at, client, "view", cut(event, 40), cut(detail.replace(/\s+/g, " "), 300)]
    .filter((p) => p !== "")
    .join(" ");
