// Streamable HTTP for the MCP server. Aporia is local only: it binds 127.0.0.1, and /mcp refuses a Host or Origin that is
// not a loopback name (DNS rebinding). /assets/* serves the built widget chunks; their names are content-hashed, so they
// are public.
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import { basename, extname, resolve, sep } from "node:path";
import {
  hostHeaderValidation,
  NodeStreamableHTTPServerTransport,
  originValidation,
} from "@modelcontextprotocol/node";
import { type AporiaServerOptions, createAporiaServerFactory } from "../server.js";

import { snapshotAssets } from "./asset-snapshot.js";

export const DEFAULT_PORT = 8731;
const LOOPBACK_HOST = "127.0.0.1";
/** Variables of the removed remote mode. Setting one is an error: an old config must not look as if it still works. */
const REMOVED_REMOTE_VARIABLES = ["APORIA_HOST", "APORIA_TOKEN", "APORIA_PUBLIC_URL"] as const;
/** The hostnames /mcp answers to, as `new URL("http://" + Host).hostname` gives them (IPv6 in brackets). */
const LOOPBACK_NAMES: readonly string[] = ["localhost", "127.0.0.1", "[::1]"];
const IMMUTABLE = "public, max-age=31536000, immutable";
/** A chunk written by scripts/build-widget.ts: `<name>-<first 8 hex of the sha256 of its text>.js`. */
const HASHED_CHUNK = /-[0-9a-f]{8}\.js$/;
const MIME: Readonly<Record<string, string>> = {
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};

export interface HttpSettings {
  readonly host: typeof LOOPBACK_HOST;
  readonly port: number;
  /** Where the widget loads engine chunks from: this server's /assets/. */
  readonly assetsBase: string;
}

export interface HttpOptions {
  /** The directory the built widget chunks live in (dist/widget/assets). */
  readonly assetRoot: string;
}

type ServerFactory = ReturnType<typeof createAporiaServerFactory>;
type HttpSnapshot = HttpOptions & { readonly assets: ReadonlyMap<string, Buffer> };

/** Refuses the variables of the removed remote mode. O(1). */
function refuseRemoteVariables(env: NodeJS.ProcessEnv): void {
  for (const name of REMOVED_REMOTE_VARIABLES) {
    if (env[name] === undefined || env[name] === "") continue;
    throw new Error(
      `${name} is no longer supported: Aporia is local only and listens on ${LOOPBACK_HOST} alone. Remove ${name} from the configuration.`,
    );
  }
}

/** The port from PORT, or the default; anything that is not a port number is refused. */
function portOf(env: NodeJS.ProcessEnv): number {
  const port = Number(env.PORT ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(`PORT must be a port from 1 to 65535, got "${String(env.PORT)}"`);
  return port;
}

/** Reads the HTTP settings from the environment. Refuses the variables of the removed remote mode. O(1). */
export function httpSettings(env: NodeJS.ProcessEnv): HttpSettings {
  refuseRemoteVariables(env);
  const port = portOf(env);
  return {
    host: LOOPBACK_HOST,
    port,
    assetsBase: `http://${LOOPBACK_HOST}:${String(port)}/assets/`,
  };
}

/** The file under assetRoot that a URL path names, or undefined when the path would leave that directory. */
export function assetPathOf(assetRoot: string, pathname: string): string | undefined {
  let relative: string;
  try {
    relative = decodeURIComponent(pathname.slice("/assets/".length));
  } catch {
    return undefined;
  }
  const file = resolve(assetRoot, relative);
  return file.startsWith(assetRoot + sep) ? file : undefined;
}

function sendText(res: ServerResponse, status: number, body: string): void {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" }).end(body);
}

/** Content-hashed chunks never change under their name, so a host may keep them forever; any other name is revalidated. */
const cacheControlOf = (file: string): string =>
  HASHED_CHUNK.test(basename(file)) ? IMMUTABLE : "no-cache";

/**
 * /assets/* for the widget chunks: public, credential-free static files. Any Origin, the opaque `null` of a sandboxed
 * iframe included, or none, gets the file with `Access-Control-Allow-Origin: *`, because a dynamic import() is a CORS
 * request. Referer is never checked. Only a content-hashed name is cached as immutable. O(file).
 */
function serveAsset(
  req: IncomingMessage,
  res: ServerResponse,
  http: HttpSnapshot,
  pathname: string,
): void {
  const file = assetPathOf(http.assetRoot, pathname);
  if (req.method !== "GET" || file === undefined) {
    sendText(res, 404, "not found");
    return;
  }
  const bytes = http.assets.get(file);
  if (bytes === undefined) {
    sendText(res, 404, "not found");
    return;
  }
  res.writeHead(200, {
    "Content-Type": MIME[extname(file)] ?? "application/octet-stream",
    "Cache-Control": cacheControlOf(file),
    "Access-Control-Allow-Origin": "*",
  });
  res.end(bytes);
}

/** Stateless: each request gets its own server and transport, closed when the response ends. */
async function serveMcp(
  req: IncomingMessage,
  res: ServerResponse,
  createServer: ServerFactory,
): Promise<void> {
  const server = createServer();
  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}

/** Answers 403 and returns false when Host or Origin is not a loopback name (DNS rebinding; MCP Streamable HTTP spec). */
function hostAllowed(req: IncomingMessage, res: ServerResponse): boolean {
  const names = [...LOOPBACK_NAMES];
  return hostHeaderValidation(names)(req, res) && originValidation(names)(req, res);
}

async function route(
  req: IncomingMessage,
  res: ServerResponse,
  createServer: ServerFactory,
  http: HttpSnapshot,
): Promise<void> {
  const { pathname } = new URL(req.url ?? "/", "http://localhost");
  if (pathname.startsWith("/assets/")) {
    serveAsset(req, res, http, pathname);
    return;
  }
  if (pathname !== "/mcp") {
    sendText(res, 404, "not found");
    return;
  }
  if (!hostAllowed(req, res)) return;
  return serveMcp(req, res, createServer);
}

/** The request listener: /mcp for the MCP server, /assets/* for the widget chunks, 404 for the rest. */
export function createHttpHandler(
  options: AporiaServerOptions,
  http: HttpOptions,
): RequestListener {
  const createServer = createAporiaServerFactory(options);
  const retained = { ...http, assets: snapshotAssets(http.assetRoot) };
  return (req, res) => {
    route(req, res, createServer, retained).catch((error: unknown) => {
      process.stderr.write(
        `aporia http: ${error instanceof Error ? error.message : String(error)}\n`,
      );
      if (!res.headersSent) sendText(res, 500, "internal error");
    });
  };
}
