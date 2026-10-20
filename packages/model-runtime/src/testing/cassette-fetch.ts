import { canonicalize, sha256Hex } from "../registry/hash.js";

export interface CassetteIO {
  read(key: string): Promise<string | undefined>;
  write(key: string, content: string): Promise<void>;
}

export interface CassetteOptions {
  readonly mode: "record" | "replay";
  readonly io: CassetteIO;
  /** Required in `record` mode; the real network `fetch`. */
  readonly fetch?: typeof fetch;
}

const REDACTED = "REDACTED";
const SECRET_HEADERS: ReadonlySet<string> = new Set(["authorization", "x-api-key", "api-key", "x-goog-api-key", "set-cookie", "cookie"]);
const SECRET_QUERY: ReadonlySet<string> = new Set(["key", "api_key", "apikey", "api-key", "token", "access_token"]);

export function redactHeaders(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, name) => {
    out[name] = SECRET_HEADERS.has(name.toLowerCase()) ? REDACTED : value;
  });
  return out;
}

export function redactUrl(raw: string): string {
  const url = new URL(raw);
  for (const name of [...url.searchParams.keys()]) if (SECRET_QUERY.has(name.toLowerCase())) url.searchParams.set(name, REDACTED);
  return url.toString();
}

const bodyText = (init: RequestInit | undefined): string => (typeof init?.body === "string" ? init.body : "");

function canonicalBody(text: string): string {
  if (text === "") return "";
  try {
    return canonicalize(JSON.parse(text));
  } catch {
    return text;
  }
}

/** Matches by method + redacted URL + hash of the canonical body (ADR-034 §7). */
export function cassetteKey(input: string | URL | Request, init: RequestInit | undefined): string {
  const url = redactUrl(input instanceof Request ? input.url : input.toString());
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  return sha256Hex(`${method}\n${url}\n${sha256Hex(canonicalBody(bodyText(init)))}`).slice(0, 32);
}

interface Meta { readonly request: { readonly method: string; readonly url: string }; readonly response: { readonly status: number; readonly headers: Record<string, string> } }

const encode = (meta: Meta, chunks: readonly string[]): string =>
  [JSON.stringify(meta), ...chunks.map((chunk) => JSON.stringify({ chunk }))].join("\n") + "\n";

function decode(content: string): { meta: Meta; chunks: string[] } {
  const [first, ...rest] = content.split("\n").filter((l) => l !== "");
  const meta = JSON.parse(first ?? "{}") as Meta;
  return { meta, chunks: rest.map((l) => (JSON.parse(l) as { chunk: string }).chunk) };
}

function toResponse(meta: Meta, chunks: readonly string[]): Response {
  const bytes = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(bytes.encode(c));
      controller.close();
    },
  });
  // Fetch forbids a body on these statuses.
  const bodiless = [101, 204, 205, 304].includes(meta.response.status);
  return new Response(bodiless ? null : body, { status: meta.response.status, headers: meta.response.headers });
}

async function readChunks(res: Response): Promise<string[]> {
  if (!res.body) return [];
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  const reader = res.body.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) chunks.push(decoder.decode(r.value, { stream: true }));
  return chunks;
}

/** Inject as the `fetch` of an `@ai-sdk/*` provider factory: records or replays real wire traffic, redacted. */
export function createCassetteFetch(o: CassetteOptions): typeof fetch {
  return async (input, init) => {
    const key = cassetteKey(input, init);
    const stored = await o.io.read(key);
    if (o.mode === "replay" || stored !== undefined) {
      if (stored === undefined) throw new Error(`cassette miss ${key}: re-record with CASSETTE_MODE=record`);
      const { meta, chunks } = decode(stored);
      return toResponse(meta, chunks);
    }
    if (!o.fetch) throw new Error("record mode needs a real fetch");
    const real = await o.fetch(input, init);
    const chunks = await readChunks(real.clone());
    const meta: Meta = {
      request: { method: init?.method ?? "GET", url: redactUrl(input instanceof Request ? input.url : input.toString()) },
      response: { status: real.status, headers: redactHeaders(real.headers) },
    };
    await o.io.write(key, encode(meta, chunks));
    return toResponse(meta, chunks);
  };
}

export const cassetteModeFromEnv = (env: Readonly<Record<string, string | undefined>>): "record" | "replay" =>
  env["CASSETTE_MODE"] === "record" ? "record" : "replay";
