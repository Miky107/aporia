import { describe, expect, it } from "vitest";
import { CODE_EXTENSIONS, sniffMaterial, splitFilename } from "./sniff.js";

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

describe("sniffMaterial", () => {
  it("detects PDFs by magic bytes, whatever the name or declared type", () => {
    expect(
      sniffMaterial({
        head: bytes("%PDF-1.7\n%..."),
        filename: "notes.txt",
        contentType: "text/plain",
      }),
    ).toEqual({ kind: "pdf", mime: "application/pdf" });
  });

  it("never lets the declared content type decide the kind", () => {
    const sniffed = sniffMaterial({
      head: bytes("plain words"),
      filename: "a.md",
      contentType: "application/pdf",
    });
    expect(sniffed?.kind).toBe("markdown");
  });

  it("classifies HTML by its opening even under a text name", () => {
    expect(
      sniffMaterial({
        head: bytes("<!DOCTYPE html><p>x"),
        filename: "page.txt",
        contentType: undefined,
      })?.kind,
    ).toBe("html");
    expect(
      sniffMaterial({
        head: bytes("  \n<html lang='en'>"),
        filename: undefined,
        contentType: undefined,
      })?.kind,
    ).toBe("html");
  });

  it("recognises HTML after a byte order mark", () => {
    expect(
      sniffMaterial({ head: bytes("\uFEFF<!doctype html>"), filename: "x", contentType: undefined })
        ?.kind,
    ).toBe("html");
  });
});

describe("sniffMaterial: extensions and fallbacks", () => {
  it("uses the extension for markdown, HTML and code", () => {
    expect(
      sniffMaterial({ head: bytes("# Title"), filename: "a.MD", contentType: undefined }),
    ).toEqual({
      kind: "markdown",
      mime: "text/markdown",
    });
    expect(
      sniffMaterial({ head: bytes("<p>x</p>"), filename: "index.htm", contentType: undefined })
        ?.kind,
    ).toBe("html");
    expect(
      sniffMaterial({ head: bytes("const x = 1"), filename: "x.ts", contentType: undefined }),
    ).toEqual({
      kind: "code",
      mime: "text/plain",
    });
  });

  it("falls back to plain text for unknown or missing extensions", () => {
    expect(
      sniffMaterial({ head: bytes("hello"), filename: "notes.xyz", contentType: undefined }),
    ).toEqual({
      kind: "text",
      mime: "text/plain",
    });
    expect(
      sniffMaterial({ head: bytes("hello"), filename: undefined, contentType: undefined })?.kind,
    ).toBe("text");
  });
});

describe("sniffMaterial: refusals and sniff window", () => {
  it("refuses content with NUL bytes", () => {
    expect(
      sniffMaterial({
        head: new Uint8Array([0x48, 0x00, 0x49]),
        filename: "a.txt",
        contentType: undefined,
      }),
    ).toBe(undefined);
  });

  it("refuses invalid UTF-8", () => {
    expect(
      sniffMaterial({
        head: new Uint8Array([0xff, 0xfe, 0x41]),
        filename: "a.txt",
        contentType: undefined,
      }),
    ).toBe(undefined);
  });

  it("refuses a short head that ends inside a multi-byte character", () => {
    const cut = bytes("€").subarray(0, 2);
    expect(sniffMaterial({ head: cut, filename: undefined, contentType: undefined })).toBe(
      undefined,
    );
  });

  it("accepts a long head cut inside a multi-byte character at the sniff window", () => {
    const head = bytes("€".repeat(2000));
    expect(head.byteLength).toBeGreaterThan(4096);
    expect(sniffMaterial({ head, filename: undefined, contentType: undefined })?.kind).toBe("text");
  });
});

describe("splitFilename", () => {
  it("returns the stem and the lowercase extension", () => {
    expect(splitFilename("Notes.Final.MD")).toEqual({ stem: "Notes.Final", extension: "md" });
  });

  it("keeps only the last path segment, for either separator", () => {
    expect(splitFilename("docs\\sub/readme.md")).toEqual({ stem: "readme", extension: "md" });
  });

  it("treats a leading dot as part of the stem", () => {
    expect(splitFilename(".bashrc")).toEqual({ stem: ".bashrc", extension: "" });
  });

  it("handles a missing name", () => {
    expect(splitFilename(undefined)).toEqual({ stem: "", extension: "" });
  });
});

describe("CODE_EXTENSIONS", () => {
  it("lists lowercase extensions without dots", () => {
    for (const extension of CODE_EXTENSIONS) {
      expect(extension).toMatch(/^[a-z0-9]+$/u);
    }
  });
});
