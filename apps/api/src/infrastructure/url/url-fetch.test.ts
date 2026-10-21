import { describe, expect, it } from "vitest";
import { MaterialRejected } from "../../application/materials/errors.js";
import type { UrlPolicy } from "../../ports/url-policy.js";
import { createUrlFetcher, parseHttpUrl, type FetchLike } from "./url-fetch.js";

const allowAll: UrlPolicy = { violations: () => Promise.resolve([]) };

async function rejectionOf(run: () => Promise<unknown>): Promise<MaterialRejected> {
  try {
    await run();
  } catch (error) {
    if (error instanceof MaterialRejected) return error;
    throw error;
  }
  throw new Error("expected a rejection");
}

async function readAll(chunks: AsyncIterable<Uint8Array>): Promise<string> {
  const parts: Uint8Array[] = [];
  for await (const chunk of chunks) parts.push(chunk);
  return new TextDecoder().decode(Buffer.concat(parts));
}

/** Replays the given responses in order and records every requested address. */
function scripted(...responses: Array<Response | Error>): { fetch: FetchLike; calls: string[] } {
  const calls: string[] = [];
  let index = 0;
  const fetch: FetchLike = (input) => {
    calls.push(input);
    const next = responses[index];
    index += 1;
    if (next === undefined) return Promise.reject(new Error("no scripted response left"));
    if (next instanceof Error) return Promise.reject(next);
    return Promise.resolve(next);
  };
  return { fetch, calls };
}

function codeOfSync(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof MaterialRejected) return error.code;
    throw error;
  }
  return "accepted";
}

describe("parseHttpUrl", () => {
  it("accepts plain http and https addresses", () => {
    expect(parseHttpUrl("https://example.com/a?b=1").href).toBe("https://example.com/a?b=1");
    expect(parseHttpUrl("http://example.com").protocol).toBe("http:");
  });

  it("refuses other schemes, credentials and malformed input as url-invalid", () => {
    for (const raw of [
      "ftp://example.com/x",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "https://user@example.com",
      "https://u:p@example.com",
      "not a url",
    ]) {
      expect(
        codeOfSync(() => parseHttpUrl(raw)),
        raw,
      ).toBe("url-invalid");
    }
  });
});

describe("createUrlFetcher", () => {
  it("returns the final address, content type and body on success", async () => {
    const { fetch, calls } = scripted(
      new Response("hello", { status: 200, headers: { "content-type": "text/plain" } }),
    );
    const result = await createUrlFetcher({ policy: allowAll, fetch }).fetch(
      "https://example.com/a",
    );
    expect(result.url).toBe("https://example.com/a");
    expect(result.contentType).toBe("text/plain");
    expect(await readAll(result.chunks)).toBe("hello");
    expect(calls).toEqual(["https://example.com/a"]);
  });

  it("checks the policy on every hop and follows redirects by hand", async () => {
    const checked: string[] = [];
    const policy: UrlPolicy = {
      violations: (url) => {
        checked.push(url);
        return Promise.resolve([]);
      },
    };
    const { fetch } = scripted(
      new Response(null, { status: 302, headers: { location: "/b" } }),
      new Response("ok", { status: 200 }),
    );
    const result = await createUrlFetcher({ policy, fetch }).fetch("https://example.com/a");
    expect(result.url).toBe("https://example.com/b");
    expect(checked).toEqual(["https://example.com/a", "https://example.com/b"]);
  });

  it("refuses a redirect to a blocked address before fetching it", async () => {
    const policy: UrlPolicy = {
      violations: (url) => Promise.resolve(url.includes("10.0.0.1") ? ["private address"] : []),
    };
    const { fetch, calls } = scripted(
      new Response(null, { status: 302, headers: { location: "http://10.0.0.1/secret" } }),
    );
    const error = await rejectionOf(() =>
      createUrlFetcher({ policy, fetch }).fetch("https://example.com/a"),
    );
    expect(error.code).toBe("url-blocked");
    expect(error.detail).toEqual(["private address"]);
    expect(calls).toEqual(["https://example.com/a"]);
  });
});

describe("createUrlFetcher: refusals", () => {
  it("refuses the first address without touching the network when the policy blocks it", async () => {
    const policy: UrlPolicy = { violations: () => Promise.resolve(["blocked"]) };
    const { fetch, calls } = scripted();
    const error = await rejectionOf(() =>
      createUrlFetcher({ policy, fetch }).fetch("https://example.com/a"),
    );
    expect(error.code).toBe("url-blocked");
    expect(calls).toEqual([]);
  });

  it("stops after the redirect limit", async () => {
    const { fetch } = scripted(
      new Response(null, { status: 301, headers: { location: "/b" } }),
      new Response(null, { status: 301, headers: { location: "/c" } }),
    );
    const error = await rejectionOf(() =>
      createUrlFetcher({ policy: allowAll, fetch, maxRedirects: 1 }).fetch("https://example.com/a"),
    );
    expect(error.code).toBe("fetch-failed");
  });

  it("refuses redirects without a usable location", async () => {
    const missing = scripted(new Response(null, { status: 302 }));
    const error = await rejectionOf(() =>
      createUrlFetcher({ policy: allowAll, fetch: missing.fetch }).fetch("https://example.com/a"),
    );
    expect(error.code).toBe("fetch-failed");

    const withCredentials = scripted(
      new Response(null, { status: 302, headers: { location: "https://user:pw@example.com/" } }),
    );
    const second = await rejectionOf(() =>
      createUrlFetcher({ policy: allowAll, fetch: withCredentials.fetch }).fetch(
        "https://example.com/a",
      ),
    );
    expect(second.code).toBe("fetch-failed");
  });

  it("maps HTTP errors to fetch-failed with the status as detail", async () => {
    const { fetch } = scripted(new Response("missing", { status: 404 }));
    const error = await rejectionOf(() =>
      createUrlFetcher({ policy: allowAll, fetch }).fetch("https://example.com/a"),
    );
    expect(error.code).toBe("fetch-failed");
    expect(error.detail).toEqual(["HTTP 404"]);
  });
});

describe("createUrlFetcher: limits and failures", () => {
  it("refuses a declared body larger than the cap before reading it", async () => {
    const { fetch } = scripted(
      new Response("x", { status: 200, headers: { "content-length": "100" } }),
    );
    const error = await rejectionOf(() =>
      createUrlFetcher({ policy: allowAll, fetch, maxBytes: 10 }).fetch("https://example.com/a"),
    );
    expect(error.code).toBe("too-large");
  });

  it("stops a streamed body that crosses the cap", async () => {
    const { fetch } = scripted(new Response("abcdefgh", { status: 200 }));
    const result = await createUrlFetcher({ policy: allowAll, fetch, maxBytes: 5 }).fetch(
      "https://example.com/a",
    );
    const error = await rejectionOf(() => readAll(result.chunks));
    expect(error.code).toBe("too-large");
  });

  it("maps network failures to fetch-failed", async () => {
    const { fetch } = scripted(new TypeError("socket hang up"));
    const error = await rejectionOf(() =>
      createUrlFetcher({ policy: allowAll, fetch }).fetch("https://example.com/a"),
    );
    expect(error.code).toBe("fetch-failed");
  });

  it("reports a timeout as fetch-failed when the deadline passes", async () => {
    const fetch: FetchLike = (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => {
          reject(new Error("aborted"));
        });
      });
    const error = await rejectionOf(() =>
      createUrlFetcher({ policy: allowAll, fetch, timeoutMs: 20 }).fetch("https://example.com/a"),
    );
    expect(error.code).toBe("fetch-failed");
    expect(error.message).toContain("too long");
  });
});
