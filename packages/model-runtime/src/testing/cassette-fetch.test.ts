import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cassetteKey, cassetteModeFromEnv, createCassetteFetch, redactHeaders, redactUrl } from "./cassette-fetch.js";
import { fileCassetteIO, memoryCassetteIO } from "./cassette-io.js";

const SECRET = "sk-super-secret-123";
const SSE = ["data: one\n\n", "data: two\n\n", "data: [DONE]\n\n"];

interface RealFetch { fetch: typeof fetch; calls: number }

function realFetch(chunks: readonly string[] = SSE, status = 200): RealFetch {
  const state: RealFetch = {
    calls: 0,
    fetch: () => {
      state.calls += 1;
      const enc = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          for (const ch of chunks) c.enqueue(enc.encode(ch));
          c.close();
        },
      });
      return Promise.resolve(new Response(body, { status, headers: { "content-type": "text/event-stream", "set-cookie": `sid=${SECRET}`, "x-id": "7" } }));
    },
  };
  return state;
}

const URL_ = `https://api.example.com/v1/chat?key=${SECRET}&alt=sse`;
const post = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({ method: "POST", body: JSON.stringify(body), headers });

async function bytesOf(res: Response): Promise<string> {
  return res.text();
}

describe("redaction", () => {
  it("redacts secret headers case-insensitively and keeps others", () => {
    const h = new Headers({ Authorization: `Bearer ${SECRET}`, "X-Api-Key": SECRET, "api-key": SECRET, "x-goog-api-key": SECRET, Accept: "text/plain" });
    expect(redactHeaders(h)).toEqual({
      authorization: "REDACTED", "x-api-key": "REDACTED", "api-key": "REDACTED", "x-goog-api-key": "REDACTED", accept: "text/plain",
    });
  });

  it("redacts secret query params and keeps others", () => {
    const url = redactUrl(`https://h/p?key=${SECRET}&API_KEY=${SECRET}&access_token=${SECRET}&alt=sse`);
    expect(url).not.toContain(SECRET);
    expect(url).toContain("alt=sse");
    expect(new URL(url).searchParams.get("key")).toBe("REDACTED");
  });
});

describe("cassetteKey", () => {
  it("is independent of header and body key order", () => {
    const a = cassetteKey(URL_, post({ a: 1, b: { x: 1, y: 2 } }, { authorization: "Bearer a", "x-one": "1" }));
    const b = cassetteKey(URL_, post({ b: { y: 2, x: 1 }, a: 1 }, { "x-one": "1", authorization: "Bearer b" }));
    expect(a).toBe(b);
  });

  it("is independent of the secret value in the URL and differs by body, method and path", () => {
    const base = cassetteKey(URL_, post({ a: 1 }));
    expect(cassetteKey(URL_.replace(SECRET, "other-secret"), post({ a: 1 }))).toBe(base);
    expect(cassetteKey(URL_, post({ a: 2 }))).not.toBe(base);
    expect(cassetteKey(URL_, { ...post({ a: 1 }), method: "PUT" })).not.toBe(base);
    expect(cassetteKey(URL_.replace("/chat", "/other"), post({ a: 1 }))).not.toBe(base);
  });

  it("handles URL objects, Requests, GET without body and non-JSON bodies", () => {
    expect(cassetteKey(new URL(URL_), post({ a: 1 }))).toBe(cassetteKey(URL_, post({ a: 1 })));
    expect(cassetteKey(new Request(URL_, { method: "POST" }), undefined)).toBe(cassetteKey(URL_, { method: "POST" }));
    expect(cassetteKey(URL_, undefined)).toBe(cassetteKey(URL_, { method: "get" }));
    expect(cassetteKey(URL_, { method: "POST", body: "not json" })).not.toBe(cassetteKey(URL_, { method: "POST", body: "other" }));
  });
});

describe("cassette fetch (memory io)", () => {
  it("records, then replays identical bytes, status and headers without the real fetch", async () => {
    const io = memoryCassetteIO();
    const real = realFetch();
    const recorded = await createCassetteFetch({ mode: "record", io, fetch: real.fetch })(URL_, post({ q: 1 }, { authorization: `Bearer ${SECRET}` }));
    const recordedBytes = await bytesOf(recorded);
    expect(recordedBytes).toBe(SSE.join(""));
    expect(real.calls).toBe(1);

    const replay = createCassetteFetch({ mode: "replay", io });
    const replayed = await replay(URL_, post({ q: 1 }, { "x-api-key": "different" }));
    expect(replayed.status).toBe(200);
    expect(replayed.headers.get("x-id")).toBe("7");
    expect(await bytesOf(replayed)).toBe(recordedBytes);
    expect(real.calls).toBe(1);
  });

  it("record mode reuses an existing cassette instead of hitting the network", async () => {
    const io = memoryCassetteIO();
    const real = realFetch();
    const f = createCassetteFetch({ mode: "record", io, fetch: real.fetch });
    await bytesOf(await f(URL_, post({ q: 1 })));
    await bytesOf(await f(URL_, post({ q: 1 })));
    expect(real.calls).toBe(1);
  });

  it("stores error statuses faithfully", async () => {
    const io = memoryCassetteIO();
    const f = createCassetteFetch({ mode: "record", io, fetch: realFetch(['{"error":"x"}'], 429).fetch });
    expect((await f(URL_, post({}))).status).toBe(429);
    expect((await createCassetteFetch({ mode: "replay", io })(URL_, post({}))).status).toBe(429);
  });

  it("replay miss throws a re-record hint", async () => {
    await expect(createCassetteFetch({ mode: "replay", io: memoryCassetteIO() })(URL_, post({}))).rejects.toThrow(/cassette miss .*CASSETTE_MODE=record/);
  });

  it("record mode without a real fetch throws", async () => {
    await expect(createCassetteFetch({ mode: "record", io: memoryCassetteIO() })(URL_, post({}))).rejects.toThrow(/needs a real fetch/);
  });

  it("handles Request inputs and bodiless responses", async () => {
    const io = memoryCassetteIO();
    const nobody: typeof fetch = () => Promise.resolve(new Response(null, { status: 204 }));
    const f = createCassetteFetch({ mode: "record", io, fetch: nobody });
    expect((await f(new Request(URL_), undefined)).status).toBe(204);
    expect([...io.files.values()][0]).toContain("https://api.example.com/v1/chat?key=REDACTED&alt=sse");
  });

  it("cassetteModeFromEnv", () => {
    expect(cassetteModeFromEnv({ CASSETTE_MODE: "record" })).toBe("record");
    expect(cassetteModeFromEnv({ CASSETTE_MODE: "x" })).toBe("replay");
    expect(cassetteModeFromEnv({})).toBe("replay");
  });
});

describe("cassette fetch (file io)", () => {
  let dir = "";
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "cassette-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("never writes secrets to disk, and replays the same bytes from a fresh instance", async () => {
    const io = fileCassetteIO(join(dir, "nested"));
    const headers = { authorization: `Bearer ${SECRET}`, "x-api-key": SECRET, "api-key": SECRET, "x-goog-api-key": SECRET };
    const recorded = await createCassetteFetch({ mode: "record", io, fetch: realFetch().fetch })(URL_, post({ q: 1 }, headers));
    const bytes = await bytesOf(recorded);

    const files = await readdir(join(dir, "nested"));
    expect(files).toHaveLength(1);
    const stored = await readFile(join(dir, "nested", files[0] ?? ""), "utf8");
    expect(stored).not.toContain(SECRET);
    expect(stored).toContain("REDACTED");
    expect(stored.split("\n").filter((l) => l !== "")).toHaveLength(1 + SSE.length);

    const replayed = await createCassetteFetch({ mode: "replay", io: fileCassetteIO(join(dir, "nested")) })(URL_, post({ q: 1 }));
    expect(await bytesOf(replayed)).toBe(bytes);
  });

  it("file io read of a missing key is undefined", async () => {
    expect(await fileCassetteIO(dir).read("nope")).toBeUndefined();
  });
});
