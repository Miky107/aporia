import { MaterialRejected } from "../../application/materials/errors.js";
import {
  MATERIAL_MAX_BYTES,
  URL_MAX_REDIRECTS,
  URL_TIMEOUT_MS,
} from "../../application/materials/limits.js";
import type { UrlPolicy } from "../../ports/url-policy.js";

export interface FetchedUrl {
  /** Address after redirects. Stored as the origin URL and used to derive the file name. */
  readonly url: string;
  readonly contentType: string | undefined;
  /** Body chunks, capped at the byte limit. Stops with too-large when the cap is crossed. */
  readonly chunks: AsyncIterable<Uint8Array>;
}

export interface UrlFetcher {
  fetch(raw: string): Promise<FetchedUrl>;
}

/** The subset of fetch the fetcher needs. Tests substitute it; production uses the global. */
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export interface UrlFetcherOptions {
  readonly policy: UrlPolicy;
  readonly fetch?: FetchLike;
  readonly maxBytes?: number;
  readonly maxRedirects?: number;
  readonly timeoutMs?: number;
}

const REDIRECT_STATUSES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);
const defaultFetch: FetchLike = (input, init) => fetch(input, init);

/** Parses a learner-supplied address. Only plain http and https addresses without credentials are accepted. */
export function parseHttpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new MaterialRejected("url-invalid", "The address is not a valid URL.");
  }
  const problem = httpProblem(url);
  if (problem !== undefined) throw new MaterialRejected("url-invalid", problem);
  return url;
}

/**
 * Fetches a URL for import. The policy is checked before every hop, so a redirect cannot reach a refused address. Redirects
 * are followed by hand. One deadline covers headers and body together.
 */
export function createUrlFetcher(options: UrlFetcherOptions): UrlFetcher {
  const fetchImpl = options.fetch ?? defaultFetch;
  const maxBytes = options.maxBytes ?? MATERIAL_MAX_BYTES;
  const maxRedirects = options.maxRedirects ?? URL_MAX_REDIRECTS;
  const timeoutMs = options.timeoutMs ?? URL_TIMEOUT_MS;
  return {
    async fetch(raw) {
      const signal = AbortSignal.timeout(timeoutMs);
      let target = parseHttpUrl(raw);
      for (let hop = 0; hop <= maxRedirects; hop++) {
        await refuseBlocked(target, options.policy);
        const response = await requestHop(fetchImpl, target, signal);
        if (!REDIRECT_STATUSES.has(response.status)) return toFetched(response, target, maxBytes);
        await discard(response);
        target = redirectTarget(response, target);
      }
      throw new MaterialRejected("fetch-failed", "The address redirects too many times.");
    },
  };
}

function httpProblem(url: URL): string | undefined {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return "Only http and https addresses can be imported.";
  }
  if (url.username !== "" || url.password !== "") {
    return "Addresses with credentials cannot be imported.";
  }
  return undefined;
}

async function refuseBlocked(target: URL, policy: UrlPolicy): Promise<void> {
  const violations = await policy.violations(target.href);
  if (violations.length > 0) {
    throw new MaterialRejected("url-blocked", "This address is not allowed.", violations);
  }
}

async function requestHop(
  fetchImpl: FetchLike,
  target: URL,
  signal: AbortSignal,
): Promise<Response> {
  try {
    return await fetchImpl(target.href, { redirect: "manual", signal });
  } catch {
    throw new MaterialRejected(
      "fetch-failed",
      signal.aborted ? "The address took too long to answer." : "The address could not be fetched.",
    );
  }
}

function redirectTarget(response: Response, from: URL): URL {
  const location = response.headers.get("location");
  const next = location === null ? undefined : resolveLocation(location, from);
  if (next === undefined || httpProblem(next) !== undefined) {
    throw new MaterialRejected(
      "fetch-failed",
      "The address redirected to a location that cannot be fetched.",
    );
  }
  return next;
}

function resolveLocation(location: string, from: URL): URL | undefined {
  try {
    return new URL(location, from);
  } catch {
    return undefined;
  }
}

function toFetched(response: Response, target: URL, maxBytes: number): FetchedUrl {
  if (!response.ok) {
    throw new MaterialRejected("fetch-failed", "The address could not be fetched.", [
      `HTTP ${String(response.status)}`,
    ]);
  }
  const declared = response.headers.get("content-length");
  if (declared !== null && Number(declared) > maxBytes) {
    throw new MaterialRejected("too-large", "The file is larger than the 25 MiB limit.");
  }
  return {
    url: target.href,
    contentType: response.headers.get("content-type") ?? undefined,
    chunks: capBody(response.body, maxBytes),
  };
}

async function* capBody(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): AsyncGenerator<Uint8Array> {
  if (body === null) return;
  const reader = body.getReader();
  let seen = 0;
  try {
    let next = await reader.read();
    while (!next.done) {
      seen += next.value.byteLength;
      if (seen > maxBytes) {
        throw new MaterialRejected("too-large", "The file is larger than the 25 MiB limit.");
      }
      yield next.value;
      next = await reader.read();
    }
  } catch (error) {
    if (error instanceof MaterialRejected) throw error;
    throw new MaterialRejected(
      "fetch-failed",
      "The address stopped responding while the file was read.",
    );
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

async function discard(response: Response): Promise<void> {
  await response.body?.cancel().catch(() => undefined);
}
