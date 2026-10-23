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
  assetPathOf,
  bearerMatches,
  httpSettings,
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
async function start(token: string | undefined): Promise<string> {
  home = await mkdtemp(join(tmpdir(), "aporia-http-"));
  const assetRoot = join(home, "assets");
  await mkdir(assetRoot);
  await writeFile(join(assetRoot, "chunk-0123abcd.js"), "export {};");
  await writeFile(join(assetRoot, "notes.txt"), "plain");
  await writeFile(join(home, "secret.txt"), "not for the web");
  const options = { store: createFsStore(home), clock, home };
  server = createServer(createHttpHandler(options, { token, assetRoot }));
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
