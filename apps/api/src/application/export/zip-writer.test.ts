import { describe, expect, it } from "vitest";
import { collectBytes, entryNamed, readZip } from "../../test-support/zip-reader.js";
import { crc32Update } from "./crc32.js";
import { oneChunk } from "./one-chunk.js";
import { ZipError, validateEntryName } from "./zip-format.js";
import { type ZipEntry, writeZip } from "./zip-writer.js";

const MODIFIED = new Date("2026-10-20T12:00:00Z");
const DATA_DESCRIPTOR_AND_UTF8 = 0x0808;
const METHOD_DEFLATE = 8;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function signal(): AbortSignal {
  return new AbortController().signal;
}

function entry(name: string, text: string): ZipEntry {
  const bytes = encoder.encode(text);
  return { name, modified: MODIFIED, content: oneChunk(() => bytes) };
}

function archive(
  entries: readonly ZipEntry[],
  limits?: { readonly maxEntries: number; readonly maxUncompressedBytes: number },
): Promise<Uint8Array> {
  return collectBytes(writeZip(entries, signal(), limits));
}

describe("CRC-32", () => {
  it('matches the standard check value for "123456789"', () => {
    expect(crc32Update(0, encoder.encode("123456789"))).toBe(0xcbf43926);
  });

  it("continues from a previous value, so chunks give the same result as one buffer", () => {
    const whole = crc32Update(0, encoder.encode("123456789"));
    const parts = crc32Update(crc32Update(0, encoder.encode("12345")), encoder.encode("6789"));
    expect(parts).toBe(whole);
  });
});

describe("ZIP writer", () => {
  it("writes entries that read back with their names, data, CRCs and general-purpose flags", async () => {
    const bytes = await archive([
      entry("account.ndjson", '{"id":"a"}\n'),
      entry("notes.txt", "hello"),
    ]);
    const entries = readZip(bytes);
    expect(entries.map((item) => item.name)).toEqual(["account.ndjson", "notes.txt"]);
    expect(decoder.decode(entryNamed(entries, "notes.txt").data)).toBe("hello");
    for (const item of entries) {
      expect(item.method).toBe(METHOD_DEFLATE);
      expect((item.flags & DATA_DESCRIPTOR_AND_UTF8) === DATA_DESCRIPTOR_AND_UTF8).toBe(true);
    }
  });

  it("writes a valid empty archive when there are no entries", async () => {
    expect(readZip(await archive([]))).toEqual([]);
  });

  it("rejects an entry name that is not a plain file name", async () => {
    await expect(archive([entry("../escape.ndjson", "x")])).rejects.toMatchObject({
      code: "invalid-name",
    });
    await expect(archive([entry("nested/path.ndjson", "x")])).rejects.toBeInstanceOf(ZipError);
  });

  it("rejects a repeated entry name", async () => {
    await expect(
      archive([entry("threads.ndjson", "a"), entry("threads.ndjson", "b")]),
    ).rejects.toMatchObject({ code: "duplicate-name" });
  });

  it("stops at the entry limit", async () => {
    const limits = { maxEntries: 1, maxUncompressedBytes: 1024 };
    await expect(archive([entry("a.txt", "1"), entry("b.txt", "2")], limits)).rejects.toMatchObject(
      { code: "entry-limit" },
    );
  });

  it("stops when the uncompressed content exceeds the size limit", async () => {
    const limits = { maxEntries: 10, maxUncompressedBytes: 8 };
    await expect(archive([entry("big.txt", "123456789")], limits)).rejects.toMatchObject({
      code: "size-limit",
    });
  });

  it("accepts content exactly at the size limit", async () => {
    const limits = { maxEntries: 10, maxUncompressedBytes: 8 };
    const entries = readZip(await archive([entry("exact.txt", "12345678")], limits));
    expect(decoder.decode(entryNamed(entries, "exact.txt").data)).toBe("12345678");
  });

  it("stops when the caller aborts the write", async () => {
    const controller = new AbortController();
    controller.abort(new Error("shutdown"));
    await expect(collectBytes(writeZip([entry("a.txt", "x")], controller.signal))).rejects.toThrow(
      "shutdown",
    );
  });
});

describe("entry names", () => {
  it("accepts the names the export writes", () => {
    for (const name of [
      "manifest.json",
      "account.ndjson",
      "learner-model.ndjson",
      "attachment_1.bin",
    ]) {
      expect(() => {
        validateEntryName(name);
      }).not.toThrow();
    }
  });

  it.each(["../x", "a/b", "a\\b", ".hidden", "", "x".repeat(101), "bad..name", "café.txt"])(
    "rejects %j",
    (name) => {
      expect(() => {
        validateEntryName(name);
      }).toThrow(ZipError);
    },
  );
});
