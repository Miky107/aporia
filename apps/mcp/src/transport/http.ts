// Streamable HTTP for the MCP server. It binds to loopback by default; a non-loopback host needs APORIA_TOKEN, and /mcp then
// requires it as a Bearer token. On loopback /mcp also refuses a Host or Origin that is not loopback or the public URL's host
// (DNS rebinding). /assets/* serves the built widget chunks; their names are content-hashed, so they are public.
import { createHash, timingSafeEqual } from "node:crypto";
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
const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);
/** The hostnames a loopback-bound server answers to, as `new URL("http://" + Host).hostname` gives them (IPv6 in brackets). */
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
  readonly host: string;
  readonly port: number;
  readonly token: string | undefined;
  /** Where the widget loads engine chunks from: the public URL plus assets/. */
  readonly assetsBase: string;
  /** The exact connector URL a remote host pastes, or undefined when no public URL is configured. */
  readonly publicUrl: string | undefined;
}

export interface HttpOptions {
  readonly token: string | undefined;
  /**
   * The hostnames (no port, IPv6 in brackets) /mcp answers to, checked against both Host and Origin; "any" turns the check off.
   * Defaults to the loopback names. The SDK's transport checks neither unless asked, so a page on a rebound DNS name could
   * otherwise reach a loopback server with a browser as its proxy.
   */
  readonly allowedHosts?: readonly string[] | "any";
  /** The directory the built widget chunks live in (dist/widget/assets). */
  readonly assetRoot: string;
}

type ServerFactory = ReturnType<typeof createAporiaServerFactory>;
type HttpSnapshot = HttpOptions & { readonly assets: ReadonlyMap<string, Buffer> };

/** The host to listen on and the token that guards it. A non-loopback host is refused without a token. */
function listenOf(env: NodeJS.ProcessEnv): { host: string; token: string | undefined } {
  const host = env.APORIA_HOST ?? "127.0.0.1";
  const token =
    env.APORIA_TOKEN === undefined || env.APORIA_TOKEN === "" ? undefined : env.APORIA_TOKEN;
  if (!LOOPBACK.has(host) && token === undefined) {
    throw new Error(
      `refusing to listen on ${host} without APORIA_TOKEN; set the token, or bind 127.0.0.1`,
    );
  }
  return { host, token };
}

/** The port from PORT, or the default; anything that is not a port number is refused. */
function portOf(env: NodeJS.ProcessEnv): number {
  const port = Number(env.PORT ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(`PORT must be a port from 1 to 65535, got "${String(env.PORT)}"`);
  return port;
}

/**
 * Where the widget loads engine chunks from: /assets/ on the origin of APORIA_PUBLIC_URL (or of the listening address).
 * The server mounts /assets/* at the root, so a public URL with a path (https://host/app) does not move them. O(1).
 */
function assetsBaseOf(env: NodeJS.ProcessEnv, host: string, port: number): string {
  const shownHost = host.includes(":") ? `[${host}]` : host;
  const publicUrl = env.APORIA_PUBLIC_URL ?? `http://${shownHost}:${String(port)}/`;
  return new URL("/assets/", publicUrl).href;
}

/**
 * The connector URL a remote host connects to, exactly as the person pastes it (its hash keys the widget's sandbox
 * domain). An origin with no path gets the MCP path, /mcp; a URL that already has a path is used verbatim. O(1).
 */
export function connectorUrlOf(env: NodeJS.ProcessEnv): string | undefined {
  const raw = env.APORIA_PUBLIC_URL?.trim();
  if (raw === undefined || raw === "") return undefined;
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error(`APORIA_PUBLIC_URL must be http or https, got "${raw}"`);
  return url.pathname === "/" ? `${url.origin}/mcp` : raw;
}

/**
 * The hostnames /mcp answers to for these settings: the loopback names plus the host of APORIA_PUBLIC_URL. A server that
 * listens beyond loopback (it then requires the token) is reached by names this process cannot know, so it checks none. O(1).
 */
export function allowedHostsOf(settings: HttpSettings): readonly string[] | "any" {
  if (!LOOPBACK.has(settings.host)) return "any";
  const published = settings.publicUrl === undefined ? [] : [new URL(settings.publicUrl).hostname];
  return [...LOOPBACK_NAMES, ...published];
}

/** Reads the HTTP settings from the environment. Refuses a non-loopback host without a token. */
export function httpSettings(env: NodeJS.ProcessEnv): HttpSettings {
  const { host, token } = listenOf(env);
  const port = portOf(env);
  return {
    host,
    port,
    token,
    assetsBase: assetsBaseOf(env, host, port),
    publicUrl: connectorUrlOf(env),
  };
}

/** Constant-time check of a Bearer header. Both sides are hashed first, so the comparison does not depend on their length. */
export function bearerMatches(header: string | undefined, token: string): boolean {
  if (header === undefined || !header.startsWith("Bearer ")) return false;
  const digest = (text: string): Buffer => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(header.slice("Bearer ".length)), digest(token));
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

/** Answers 403 and returns false when Host or Origin names a host /mcp does not serve (DNS rebinding; MCP Streamable HTTP spec). */
function hostAllowed(req: IncomingMessage, res: ServerResponse, http: HttpSnapshot): boolean {
  const allowed = http.allowedHosts ?? LOOPBACK_NAMES;
  if (allowed === "any") return true;
  const names = [...allowed];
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
  if (!hostAllowed(req, res, http)) return;
  if (http.token !== undefined && !bearerMatches(req.headers.authorization, http.token)) {
    res.setHeader("WWW-Authenticate", "Bearer");
    sendText(res, 401, "unauthorized");
    return;
  }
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
