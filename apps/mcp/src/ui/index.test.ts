import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { RESOURCE } from "../shared/types.js";
import { assetFiles, assetsOrigin, registerWidgetResources, uiDomain, viewMeta } from "./index.js";

type Read = (...args: unknown[]) => unknown;

function builtDir(): string {
  const dir = `${mkdtempSync(join(tmpdir(), "aporia-widget-"))}/`;
  writeFileSync(`${dir}figure.html`, "<p>figure</p>");
  mkdirSync(`${dir}assets`);
  writeFileSync(`${dir}assets/space3d.js`, "var x = 1;");
  writeFileSync(`${dir}assets/notes.txt`, "skip");
  return dir;
}

function fakeServer(): { server: never; reads: Map<string, { meta: unknown; read: Read }> } {
  const reads = new Map<string, { meta: unknown; read: Read }>();
  const registerResource = vi.fn((_name: string, uri: string, meta: unknown, read: Read) => {
    reads.set(uri, { meta, read });
  });
  return { server: { registerResource } as never, reads };
}

const contentOf = async (read: Read | undefined, uri: string): Promise<Record<string, unknown>> => {
  const result = (await read?.(new URL(uri), {})) as { contents: Record<string, unknown>[] };
  return result.contents[0] ?? {};
};

describe("widget resources", () => {
  it("registers the figure view alone with the app mime type and the asset origin as the only domain", async () => {
    const { server, reads } = fakeServer();
    registerWidgetResources(server, {
      widgetDir: builtDir(),
      assetsBase: "https://cdn.test/assets/",
    });
    const figure = await contentOf(reads.get(RESOURCE.figure)?.read, RESOURCE.figure);
    expect(figure["mimeType"]).toBe("text/html;profile=mcp-app");
    expect(figure["text"]).toBe("<p>figure</p>");
    expect(figure["_meta"]).toEqual({
      ui: { csp: { resourceDomains: ["https://cdn.test"] }, prefersBorder: false },
    });
    expect([...reads.keys()].filter((uri) => !uri.startsWith("ui://aporia/assets/"))).toEqual([
      RESOURCE.figure,
    ]);
  });

  it("offers every engine chunk as a text resource", async () => {
    const { server, reads } = fakeServer();
    const dir = builtDir();
    registerWidgetResources(server, { widgetDir: dir });
    expect(assetFiles(dir)).toEqual(["space3d.js"]);
    const chunk = await contentOf(
      reads.get("ui://aporia/assets/space3d.js")?.read,
      "ui://aporia/assets/space3d.js",
    );
    expect(chunk).toMatchObject({ mimeType: "text/javascript", text: "var x = 1;" });
  });

  it("keeps HTML and unread chunks from the same build after installation removal", async () => {
    const { server, reads } = fakeServer();
    const dir = builtDir();
    registerWidgetResources(server, { widgetDir: dir });
    writeFileSync(`${dir}figure.html`, "<p>replacement</p>");
    writeFileSync(`${dir}assets/space3d.js`, "replacement();");
    rmSync(dir, { recursive: true });
    expect((await contentOf(reads.get(RESOURCE.figure)?.read, RESOURCE.figure))["text"]).toBe(
      "<p>figure</p>",
    );
    const uri = "ui://aporia/assets/space3d.js";
    expect((await contentOf(reads.get(uri)?.read, uri))["text"]).toBe("var x = 1;");
  });

  it("says the widget is not built rather than failing", async () => {
    const { server, reads } = fakeServer();
    registerWidgetResources(server, {
      widgetDir: `${mkdtempSync(join(tmpdir(), "aporia-empty-"))}/`,
    });
    expect((await contentOf(reads.get(RESOURCE.figure)?.read, RESOURCE.figure))["text"]).toContain(
      "not built",
    );
  });
});

describe("widget origins and domains", () => {
  it("reads only absolute http origins", () => {
    expect(assetsOrigin("https://a.test/x/")).toBe("https://a.test");
    expect(assetsOrigin("file:///tmp")).toBeUndefined();
    expect(assetsOrigin("not a url")).toBeUndefined();
    expect(viewMeta().ui.csp.resourceDomains).toEqual([]);
  });

  it("derives Claude's sandbox domain from the exact connector URL", () => {
    expect(uiDomain("https://example.com/mcp")).toBe(
      "c3d80a4ed901ee05b21755a88273b4a4.claudemcpcontent.com",
    );
    expect(uiDomain("https://example.com/mcp/")).not.toBe(uiDomain("https://example.com/mcp"));
  });

  it("declares the domain on the view only for a public URL", async () => {
    const { server, reads } = fakeServer();
    registerWidgetResources(server, {
      widgetDir: builtDir(),
      publicUrl: "https://example.com/mcp",
    });
    const domain = "c3d80a4ed901ee05b21755a88273b4a4.claudemcpcontent.com";
    expect(reads.get(RESOURCE.figure)?.meta).toMatchObject({ _meta: { ui: { domain } } });
    expect(
      (await contentOf(reads.get(RESOURCE.figure)?.read, RESOURCE.figure))["_meta"],
    ).toMatchObject({ ui: { domain } });
    expect(viewMeta({ assetsBase: "https://cdn.test/a/" }).ui).not.toHaveProperty("domain");
    expect(viewMeta({ publicUrl: "" }).ui).not.toHaveProperty("domain");
  });
});
