import { mkdir, realpath, symlink, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GatewayError } from "../errors";
import { cleanup, tempDir } from "../testing/helpers";
import {
  MAX_READ_BYTES,
  isInside,
  prepareFolder,
  prepareReadRoots,
  realpathWithin,
  resolveReadablePath,
} from "./paths";

afterEach(cleanup);

const DENIED = "Path is not readable: not found or outside the granted folders";

describe("isInside", () => {
  it("accepts the root itself and its descendants", () => {
    expect(isInside("/a/b", "/a/b")).toBe(true);
    expect(isInside("/a/b/c/d.txt", "/a/b")).toBe(true);
  });

  it("rejects parents, siblings and lookalike prefixes", () => {
    expect(isInside("/a", "/a/b")).toBe(false);
    expect(isInside("/a/bc/file", "/a/b")).toBe(false);
    expect(isInside("/a/b/../c", "/a/b")).toBe(false);
  });
});

describe("prepareFolder", () => {
  it("returns the real path of an existing directory", async () => {
    const root = await tempDir();
    await expect(prepareFolder(root)).resolves.toBe(await realpath(root));
  });

  it("rejects relative paths", async () => {
    await expect(prepareFolder("relative/dir")).rejects.toMatchObject({ code: "invalid_request" });
  });

  it("rejects folders that do not exist", async () => {
    const root = await tempDir();
    await expect(prepareFolder(join(root, "missing"))).rejects.toBeInstanceOf(GatewayError);
  });

  it("rejects paths that are files", async () => {
    const root = await tempDir();
    const file = join(root, "a.txt");
    await writeFile(file, "x");
    await expect(prepareFolder(file)).rejects.toThrow("is not a directory");
  });
});

describe("prepareReadRoots", () => {
  it("canonicalises every granted folder", async () => {
    const first = await tempDir();
    const second = await tempDir();
    await expect(prepareReadRoots([first, second])).resolves.toEqual([
      await realpath(first),
      await realpath(second),
    ]);
  });
});

describe("realpathWithin", () => {
  it("returns the real path of a file inside a root", async () => {
    const root = await tempDir();
    const file = join(root, "a.txt");
    await writeFile(file, "x");
    await expect(realpathWithin(file, [await realpath(root)])).resolves.toBe(await realpath(file));
  });

  it("returns undefined for missing, relative and out-of-scope paths", async () => {
    const root = await tempDir();
    const outside = await tempDir();
    await writeFile(join(outside, "s.txt"), "x");
    const roots = [await realpath(root)];
    await expect(realpathWithin(join(root, "missing.txt"), roots)).resolves.toBeUndefined();
    await expect(realpathWithin("a.txt", roots)).resolves.toBeUndefined();
    await expect(realpathWithin(join(outside, "s.txt"), roots)).resolves.toBeUndefined();
  });
});

describe("resolveReadablePath", () => {
  it("resolves a regular file inside a granted folder", async () => {
    const root = await tempDir();
    const file = join(root, "notes.txt");
    await writeFile(file, "hello");
    await expect(resolveReadablePath(file, [await realpath(root)])).resolves.toBe(
      await realpath(file),
    );
  });

  it("rejects traversal that climbs out of the grant", async () => {
    const root = await tempDir();
    const outside = await tempDir();
    await writeFile(join(outside, "secret.txt"), "secret");
    const traversal = join(root, "..", basename(outside), "secret.txt");
    await expect(resolveReadablePath(traversal, [await realpath(root)])).rejects.toThrow(DENIED);
  });

  it("rejects a symlink inside the grant that points outside it", async () => {
    const root = await tempDir();
    const outside = await tempDir();
    const secret = join(outside, "secret.txt");
    await writeFile(secret, "secret");
    const link = join(root, "link.txt");
    await symlink(secret, link);
    await expect(resolveReadablePath(link, [await realpath(root)])).rejects.toThrow(DENIED);
  });

  it("gives the same message for missing and out-of-scope paths", async () => {
    const root = await tempDir();
    const outside = await tempDir();
    await writeFile(join(outside, "s.txt"), "x");
    const roots = [await realpath(root)];
    await expect(resolveReadablePath(join(root, "missing.txt"), roots)).rejects.toThrow(DENIED);
    await expect(resolveReadablePath(join(outside, "s.txt"), roots)).rejects.toThrow(DENIED);
  });

  it("rejects relative paths", async () => {
    const root = await tempDir();
    await expect(resolveReadablePath("notes.txt", [await realpath(root)])).rejects.toThrow(DENIED);
  });

  it("rejects directories", async () => {
    const root = await tempDir();
    const sub = join(root, "sub");
    await mkdir(sub);
    await expect(resolveReadablePath(sub, [await realpath(root)])).rejects.toThrow(
      "Path is not a regular file",
    );
  });

  it("rejects files larger than the read limit", async () => {
    const root = await tempDir();
    const big = join(root, "big.bin");
    await writeFile(big, Buffer.alloc(MAX_READ_BYTES + 1));
    await expect(resolveReadablePath(big, [await realpath(root)])).rejects.toThrow("read limit");
  });
});
