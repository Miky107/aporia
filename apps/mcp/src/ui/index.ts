// The widget resource the server offers hosts (MCP Apps): the figure view as self-contained HTML built by
// scripts/build-widget.ts into dist/widget/, plus every engine chunk as `ui://aporia/assets/<file>` so a stdio host that
// relays resource reads can load the 3D engine without any network origin. The server never imports widget code: it
// only reads the built files.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { RESOURCE_MIME_TYPE, registerAppResource } from "@modelcontextprotocol/ext-apps/server";

import { ASSET_URI_PREFIX, RESOURCE } from "../shared/types.js";

type Server = Parameters<typeof registerAppResource>[0];

export interface WidgetResourceOptions {
  /** Absolute URL the engine chunks are served from over HTTP; its origin is the only domain the views may load. */
  readonly assetsBase?: string | undefined;
  /**
   * The exact connector URL a remote host connects to (scheme, path and any trailing slash included, e.g.
   * `https://name.example/mcp`). It sets `_meta.ui.domain`; absent over stdio, where there is no URL to hash.
   */
  readonly publicUrl?: string | undefined;
  /** Directory of the built widget; defaults to dist/widget next to the bundle or the package. */
  readonly widgetDir?: string | undefined;
  /** Called on each read of a view or chunk, for the request log. */
  readonly onRead?: ((uri: string) => void) | undefined;
}

const VIEWS = [
  {
    uri: RESOURCE.figure,
    file: "figure.html",
    name: "Aporia figure",
    description: "An Aporia figure: the drawing alone; the conversation happens in chat.",
  },
] as const;

const NOT_BUILT = (file: string): string =>
  `<!doctype html><meta charset="utf-8"><p>Widget not built: run pnpm --dir apps/mcp build:widget (${file}).</p>`;

/** The built widget directory: next to the server bundle (dist/), else the package's dist/widget. O(1). */
export function widgetDirOf(given?: string): string {
  if (given) return given;
  const candidates = [
    new URL("./widget/", import.meta.url),
    new URL("../../dist/widget/", import.meta.url),
  ].map((u) => fileURLToPath(u));
  return (
    candidates.find((dir) => existsSync(`${dir}figure.html`)) ??
    candidates[candidates.length - 1] ??
    ""
  );
}

/** The origin of `assetsBase`, or none when it is absent or not an absolute http(s) URL. O(1). */
export function assetsOrigin(assetsBase: string | undefined): string | undefined {
  if (!assetsBase) return undefined;
  try {
    const url = new URL(assetsBase);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Claude's sandbox origin for a remote server: the first 32 hex digits of SHA-256 of the connector URL, exactly as
 * configured, then `.claudemcpcontent.com`. O(url length).
 */
export function uiDomain(publicUrl: string): string {
  return `${createHash("sha256").update(publicUrl).digest("hex").slice(0, 32)}.claudemcpcontent.com`;
}

/** Resource `_meta`: open to keys other hosts define, like the SDK's own type. */
export interface ViewMeta {
  readonly [key: string]: unknown;
  readonly ui: {
    readonly csp: { readonly resourceDomains: string[] };
    readonly prefersBorder: boolean;
    readonly domain?: string;
  };
}

/**
 * The `_meta.ui` of a view: the asset origin as the only resource domain, no connect or frame domains, and the sandbox
 * domain only when the server has a public URL. O(url length).
 */
export function viewMeta(
  options: Pick<WidgetResourceOptions, "assetsBase" | "publicUrl"> = {},
): ViewMeta {
  const origin = assetsOrigin(options.assetsBase);
  const domain = options.publicUrl ? { domain: uiDomain(options.publicUrl) } : {};
  return {
    ui: { csp: { resourceDomains: origin ? [origin] : [] }, prefersBorder: false, ...domain },
  };
}

const readText = (path: string, fallback: string): string =>
  existsSync(path) ? readFileSync(path, "utf8") : fallback;

/** Engine chunk files of the build, sorted. O(files). */
export function assetFiles(dir: string): string[] {
  const assets = `${dir}assets`;
  return existsSync(assets)
    ? readdirSync(assets)
        .filter((f) => f.endsWith(".js"))
        .sort()
    : [];
}

export type WidgetSnapshot = ReadonlyMap<string, string>;

/** Retain one complete widget build for a process or connection. O(total bytes). */
export function snapshotWidget(options: WidgetResourceOptions = {}): WidgetSnapshot {
  const dir = widgetDirOf(options.widgetDir);
  return new Map([
    ...VIEWS.map(
      (view) => [view.file, readText(`${dir}${view.file}`, NOT_BUILT(view.file))] as const,
    ),
    ...assetFiles(dir)
      .filter((file) => !existsSync(`${dir}assets/${file.replace(/\.js$/, "-part-0.js")}`))
      .map((file) => [`assets/${file}`, readText(`${dir}assets/${file}`, "")] as const),
  ]);
}

/** Register retained engine chunks without filesystem access. O(files). */
function registerAssets(
  server: Server,
  snapshot: WidgetSnapshot,
  onRead?: (uri: string) => void,
): void {
  for (const [path, text] of snapshot) {
    if (snapshot.has(path.replace(/\.js$/, "-part-0.js"))) continue;
    if (!path.startsWith("assets/")) continue;
    const file = path.slice("assets/".length);
    const uri = `${ASSET_URI_PREFIX}${file}`;
    server.registerResource(`Aporia engine ${file}`, uri, { mimeType: "text/javascript" }, () => {
      onRead?.(uri);
      return { contents: [{ uri, mimeType: "text/javascript", text }] };
    });
  }
}

/**
 * Registers the versioned figure resource (mime `text/html;profile=mcp-app`) and the engine chunks.
 * Snapshot HTML and chunks at registration, O(total bytes); resource reads perform no filesystem access.
 * Restart the server after rebuilding to publish the new build coherently.
 * Pass `publicUrl` only for a remote connector: Claude rejects a `ui.domain` it cannot match to the connector URL.
 */
export function registerWidgetResources(
  server: Server,
  options: WidgetResourceOptions = {},
  snapshot = snapshotWidget(options),
): void {
  const meta = viewMeta(options);
  for (const view of VIEWS) {
    const text = snapshot.get(view.file) ?? NOT_BUILT(view.file);
    registerAppResource(
      server,
      view.name,
      view.uri,
      { description: view.description, _meta: meta },
      () => {
        options.onRead?.(view.uri);
        return {
          contents: [
            {
              uri: view.uri,
              mimeType: RESOURCE_MIME_TYPE,
              text,
              _meta: meta,
            },
          ],
        };
      },
    );
  }
  registerAssets(server, snapshot, options.onRead);
}
