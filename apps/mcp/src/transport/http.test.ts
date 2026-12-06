import {
  createServer,
  request,
  type IncomingHttpHeaders,
  type OutgoingHttpHeaders,
  type Server,
} from "node:http";
import type { AddressInfo } from "node:net";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import {
  connectorUrlOf,
  createHttpHandler,
  DEFAULT_PORT,
  allowedHostsOf,
  assetPathOf,
  bearerMatches,
  httpSettings,
  type HttpOptions,
} from "./http.js";

const clock = { now: () => new Date("2026-10-21T12:00:00.000Z") };
const ASSET_ROOT = "/srv/aporia/dist/widget/assets";

describe("bearer token", () => {
  it("accepts the exact token", () => {
    expect(bearerMatches("Bearer s3cret", "s3cret")).toBe(true);
  });

  it("refuses a missing header, another scheme, a wrong token and a token that is only a prefix", () => {
    expect(bearerMatches(undefined, "s3cret")).toBe(false);
    expect(bearerMatches("Basic s3cret", "s3cret")).toBe(false);
    expect(bearerMatches("Bearer s3cr3t", "s3cret")).toBe(false);
    expect(bearerMatches("Bearer s3cr", "s3cret")).toBe(false);
  });
});

describe("asset paths", () => {
  it("maps a name under the asset root", () => {
    expect(assetPathOf(ASSET_ROOT, "/assets/figure-abc.js")).toBe(
      join(ASSET_ROOT, "figure-abc.js"),
    );
  });

  it("refuses every path that would leave the asset root", () => {
    expect(assetPathOf(ASSET_ROOT, "/assets/../../etc/passwd")).toBeUndefined();
    expect(assetPathOf(ASSET_ROOT, "/assets/%2e%2e%2fsecret.txt")).toBeUndefined();
    expect(assetPathOf(ASSET_ROOT, "/assets/../assets-evil/x.js")).toBeUndefined();
    expect(assetPathOf(ASSET_ROOT, "/assets/%E0%A4%A")).toBeUndefined();
  });
});

describe("HTTP settings", () => {
  it("binds loopback on the default port without a token", () => {
    const settings = httpSettings({});
    expect(settings).toMatchObject({ host: "127.0.0.1", port: DEFAULT_PORT, token: undefined });
    expect(settings.assetsBase).toBe(`http://127.0.0.1:${String(DEFAULT_PORT)}/assets/`);
  });

  it("refuses a non-loopback host without a token, and accepts it with one", () => {
    expect(() => httpSettings({ APORIA_HOST: "0.0.0.0" })).toThrow(/APORIA_TOKEN/);
    expect(httpSettings({ APORIA_HOST: "0.0.0.0", APORIA_TOKEN: "t" }).token).toBe("t");
  });

  it("treats an empty token as no token, and refuses a port out of range", () => {
    expect(httpSettings({ APORIA_TOKEN: "" }).token).toBeUndefined();
    expect(() => httpSettings({ PORT: "70000" })).toThrow(/PORT/);
  });

  it("builds the asset base on the origin of the public URL, whatever path it has", () => {
    expect(httpSettings({ APORIA_PUBLIC_URL: "https://aporia.example" }).assetsBase).toBe(
      "https://aporia.example/assets/",
    );
    expect(httpSettings({ APORIA_PUBLIC_URL: "https://aporia.example/app" }).assetsBase).toBe(
      "https://aporia.example/assets/",
    );
    expect(httpSettings({ APORIA_PUBLIC_URL: "https://aporia.example/app/mcp" }).assetsBase).toBe(
      "https://aporia.example/assets/",
    );
  });

  it("gives an origin the MCP path as the connector URL", () => {
    expect(connectorUrlOf({ APORIA_PUBLIC_URL: "https://aporia.example" })).toBe(
      "https://aporia.example/mcp",
    );
    expect(connectorUrlOf({ APORIA_PUBLIC_URL: "https://aporia.example/" })).toBe(
      "https://aporia.example/mcp",
    );
    expect(httpSettings({ APORIA_PUBLIC_URL: "https://aporia.example" }).publicUrl).toBe(
      "https://aporia.example/mcp",
    );
  });

  it("uses a connector URL that already has a path verbatim, trailing slash included", () => {
    expect(connectorUrlOf({ APORIA_PUBLIC_URL: "https://aporia.example/mcp" })).toBe(
      "https://aporia.example/mcp",
    );
    expect(connectorUrlOf({ APORIA_PUBLIC_URL: "https://aporia.example/app/" })).toBe(
      "https://aporia.example/app/",
    );
  });

  it("has no connector URL without a public URL, and refuses a public URL that is not http or https", () => {
    expect(httpSettings({}).publicUrl).toBeUndefined();
    expect(connectorUrlOf({ APORIA_PUBLIC_URL: "" })).toBeUndefined();
    expect(() => connectorUrlOf({ APORIA_PUBLIC_URL: "ftp://aporia.example" })).toThrow(
      /http or https/,
    );
  });
});

/** A GET with exactly these headers: fetch would add or drop some (Origin, Referer) on its own. */
function get(
  url: string,
  headers: OutgoingHttpHeaders,
): Promise<{ status: number; headers: IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const req = request(url, { headers }, (res) => {
      res.resume();
      resolve({ status: res.statusCode ?? 0, headers: res.headers });
    });
    req.on("error", reject);
    req.end();
  });
}

let server: Server | undefined;
let home: string | undefined;

afterEach(async () => {
  await new Promise<void>((done) => {
    if (server === undefined) {
      done();
      return;
    }
    server.close(() => {
      done();
    });
  });
  server = undefined;
  if (home !== undefined) await rm(home, { recursive: true, force: true });
  home = undefined;
});

/** Starts a server over a temp home with a hashed chunk, an unhashed file and one file outside the asset root; returns its base URL. */
async function start(
  token: string | undefined,
  hosts: Pick<HttpOptions, "allowedHosts"> = {},
): Promise<string> {
  home = await mkdtemp(join(tmpdir(), "aporia-http-"));
  const assetRoot = join(home, "assets");
  await mkdir(assetRoot);
  await writeFile(join(assetRoot, "chunk-0123abcd.js"), "export {};");
  await writeFile(join(assetRoot, "notes.txt"), "plain");
  await writeFile(join(home, "secret.txt"), "not for the web");
  const options = { store: createFsStore(home), clock, home };
  server = createServer(createHttpHandler(options, { token, assetRoot, ...hosts }));
  await new Promise<void>((ready) => server?.listen(0, "127.0.0.1", ready));
  return `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

describe("asset routes", () => {
  const CHUNK = "/assets/chunk-0123abcd.js";

  it("serves a hashed chunk as immutable and gives the right type", async () => {
    const base = await start("t");
    const res = await fetch(`${base}${CHUNK}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(res.headers.get("content-type")).toContain("text/javascript");
  });

  it("serves the captured bytes after assets are replaced and removed", async () => {
    const base = await start(undefined);
    if (home === undefined) throw new Error("missing test home");
    await writeFile(join(home, "assets", "chunk-0123abcd.js"), "replacement");
    await rm(join(home, "assets"), { recursive: true });
    expect(await (await fetch(`${base}${CHUNK}`)).text()).toBe("export {};");
    expect(await (await fetch(`${base}/assets/notes.txt`)).text()).toBe("plain");
  });

  it("revalidates a file whose name carries no content hash", async () => {
    const base = await start("t");
    const res = await fetch(`${base}/assets/notes.txt`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-cache");
  });

  it("answers any Origin, the opaque null and none included, with a wildcard and no credentials", async () => {
    const base = await start("t");
    const origins: readonly OutgoingHttpHeaders[] = [
      {},
      { Origin: "null" },
      { Origin: "https://evil.example" },
      { Origin: "http://localhost:5180" },
    ];
    for (const headers of origins) {
      const res = await get(`${base}${CHUNK}`, headers);
      expect(res.status).toBe(200);
      expect(res.headers["access-control-allow-origin"]).toBe("*");
      expect(res.headers["access-control-allow-credentials"]).toBeUndefined();
    }
  });

  it("never checks the Referer", async () => {
    const base = await start("t");
    const res = await get(`${base}${CHUNK}`, {
      Origin: "null",
      Referer: "https://evil.example/page",
    });
    expect(res.status).toBe(200);
  });

  it("answers 404 for a missing asset", async () => {
    const base = await start("t");
    expect((await get(`${base}/assets/missing-0123abcd.js`, { Origin: "null" })).status).toBe(404);
  });

  it("answers 404 for a traversal attempt that would reach a file outside the asset root", async () => {
    const base = await start("t");
    expect((await fetch(`${base}/assets/%2e%2e%2fsecret.txt`)).status).toBe(404);
    expect((await get(`${base}/assets/..%2fsecret.txt`, { Origin: "null" })).status).toBe(404);
  });
});

describe("HTTP routes", () => {
  it("requires the Bearer token on /mcp when one is set", async () => {
    const base = await start("t");
    const res = await fetch(`${base}/mcp`, { method: "POST" });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe("Bearer");
  });

  it("answers 404 for any other path", async () => {
    const base = await start(undefined);
    expect((await fetch(`${base}/nope`)).status).toBe(404);
  });
});

/** A POST with exactly these headers, the way a browser page or a client would send it. */
function post(
  url: string,
  headers: OutgoingHttpHeaders,
  body: string,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request(url, { method: "POST", headers }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => (text += chunk));
      res.on("end", () => {
        resolve({ status: res.statusCode ?? 0, body: text });
      });
    });
    req.on("error", reject);
    req.end(body);
  });
}

const INITIALIZE = JSON.stringify({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "dns-test", version: "0" },
  },
});
const MCP_HEADERS = {
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
};

describe("DNS rebinding protection on /mcp", () => {
  it("answers a normal loopback request, with or without a local Origin", async () => {
    const base = await start(undefined);
    expect((await post(`${base}/mcp`, MCP_HEADERS, INITIALIZE)).status).toBe(200);
    const local = { ...MCP_HEADERS, Origin: "http://localhost:6274" };
    expect((await post(`${base}/mcp`, local, INITIALIZE)).status).toBe(200);
  });

  it("refuses a Host that is not loopback: a rebound name reaches the server with its own Host", async () => {
    const base = await start(undefined);
    const res = await post(`${base}/mcp`, { ...MCP_HEADERS, Host: "evil.example" }, INITIALIZE);
    expect(res.status).toBe(403);
    expect(res.body).toContain("Invalid Host");
  });

  it("refuses an Origin that is not loopback, the opaque null included", async () => {
    const base = await start(undefined);
    for (const origin of ["http://evil.example", "https://evil.example:8731", "null"]) {
      const res = await post(`${base}/mcp`, { ...MCP_HEADERS, Origin: origin }, INITIALIZE);
      expect(res.status, origin).toBe(403);
    }
  });

  it("checks the Host before the token, and still requires the token for an accepted Host", async () => {
    const base = await start("t");
    const evil = await post(`${base}/mcp`, { ...MCP_HEADERS, Host: "evil.example" }, INITIALIZE);
    expect(evil.status).toBe(403);
    expect((await post(`${base}/mcp`, MCP_HEADERS, INITIALIZE)).status).toBe(401);
    const bearer = { ...MCP_HEADERS, Authorization: "Bearer t" };
    expect((await post(`${base}/mcp`, bearer, INITIALIZE)).status).toBe(200);
  });

  it("accepts the host of the public URL, whatever port it carries, and nothing else", async () => {
    const hosts = allowedHostsOf(httpSettings({ APORIA_PUBLIC_URL: "https://aporia.example/mcp" }));
    const base = await start(undefined, { allowedHosts: hosts });
    for (const host of ["aporia.example", "aporia.example:8443", "localhost"]) {
      const res = await post(`${base}/mcp`, { ...MCP_HEADERS, Host: host }, INITIALIZE);
      expect(res.status, host).toBe(200);
    }
    const origin = { ...MCP_HEADERS, Origin: "https://aporia.example" };
    expect((await post(`${base}/mcp`, origin, INITIALIZE)).status).toBe(200);
    const evil = await post(`${base}/mcp`, { ...MCP_HEADERS, Host: "evil.example" }, INITIALIZE);
    expect(evil.status).toBe(403);
  });

  it("leaves /assets public to any Host and Origin, the null of a sandboxed iframe included", async () => {
    const base = await start(undefined);
    const res = await get(`${base}/assets/chunk-0123abcd.js`, {
      Host: "evil.example",
      Origin: "null",
    });
    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe("*");
  });
});

describe("allowed hosts", () => {
  it("are the loopback names, plus the public URL's host when one is set", () => {
    expect(allowedHostsOf(httpSettings({}))).toEqual(["localhost", "127.0.0.1", "[::1]"]);
    const withPublic = httpSettings({ APORIA_PUBLIC_URL: "https://aporia.example:8443/app" });
    expect(allowedHostsOf(withPublic)).toEqual([
      "localhost",
      "127.0.0.1",
      "[::1]",
      "aporia.example",
    ]);
  });

  it("are not checked when the server listens beyond loopback: the token is the guard there", () => {
    const open = httpSettings({ APORIA_HOST: "0.0.0.0", APORIA_TOKEN: "t" });
    expect(allowedHostsOf(open)).toBe("any");
  });
});
