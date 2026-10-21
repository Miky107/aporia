import { describe, expect, it } from "vitest";
import { readdir, symlink } from "node:fs/promises";
import { join } from "node:path";
import { createUrlFetcher, type FetchLike } from "../../infrastructure/url/url-fetch.js";
import { MaterialRejected } from "./errors.js";
import { type RepositoryCloner } from "./intake.js";
import { GIT_MAX_FILES, GIT_MAX_FILE_BYTES } from "./limits.js";
import {
  REPO_URL,
  allowAll,
  blockAll,
  cloner,
  enc,
  harness,
  rejectionOf,
  scratchDir,
  storedText,
  streamOf,
  type CloneCall,
  type Populate,
  writeTree,
} from "./intake.harness.js";

describe("importUrl", () => {
  it("imports a page and keys it by its final address without query or fragment", async () => {
    const page = new Response("<!doctype html><title>Intro</title>", {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
    const h = harness({
      urls: createUrlFetcher({ policy: allowAll, fetch: () => Promise.resolve(page) }),
    });
    const accepted = await h.intake.importUrl(
      "alice",
      "https://example.com/docs/Intro%20Guide.html?token=abc#frag",
    );

    expect(accepted.created).toBe(true);
    expect(accepted.material).toMatchObject({
      title: "Intro Guide",
      kind: "html",
      origin: "url",
      originUrl: "https://example.com/docs/Intro%20Guide.html",
    });
  });

  it("stores the origin without user, password, query or fragment", async () => {
    const urls = {
      fetch: () =>
        Promise.resolve({
          url: "https://u:p@example.com/a/Notes.md?x=1#y",
          contentType: "text/markdown",
          chunks: streamOf(enc("# Notes\n")).body,
        }),
    };
    const h = harness({ urls });
    const accepted = await h.intake.importUrl("alice", "https://example.com/a/Notes.md");

    expect(accepted.material.originUrl).toBe("https://example.com/a/Notes.md");
    expect(accepted.material.title).toBe("Notes");
  });

  it("refuses a blocked address without fetching it", async () => {
    const calls: string[] = [];
    const fetch: FetchLike = (input) => {
      calls.push(input);
      return Promise.resolve(new Response("x"));
    };
    const h = harness({ urls: createUrlFetcher({ policy: blockAll, fetch }) });
    const error = await rejectionOf(() => h.intake.importUrl("alice", "https://example.com/a.md"));

    expect(error.code).toBe("url-blocked");
    expect(error.detail).toEqual(["private network"]);
    expect(calls).toEqual([]);
    expect(h.rows.size).toBe(0);
  });

  it("refuses a non-http address as url-invalid before any network call", async () => {
    const calls: string[] = [];
    const fetch: FetchLike = (input) => {
      calls.push(input);
      return Promise.resolve(new Response("x"));
    };
    const h = harness({ urls: createUrlFetcher({ policy: allowAll, fetch }) });
    const error = await rejectionOf(() => h.intake.importUrl("alice", "ftp://example.com/a.txt"));

    expect(error.code).toBe("url-invalid");
    expect(calls).toEqual([]);
  });
});

describe("importGit", () => {
  it("renders the tree as one markdown document in path order and skips what is not text", async () => {
    const calls: CloneCall[] = [];
    const populate: Populate = async (root) => {
      await writeTree(root, {
        "README.md": "# Readme\n",
        "src/main.ts": "export const x = 1;\n",
        "docs/guide.txt": "Guide body\n",
        "logo.png": new Uint8Array([0x89, 0x50, 0x00, 0x47]),
        "manual.pdf": "%PDF-1.7\n%...",
        "legacy.txt": new Uint8Array([0x63, 0x61, 0xf1]),
        "big.txt": "a".repeat(GIT_MAX_FILE_BYTES + 1),
        ".git/config": "secret-config",
      });
      await symlink(join(root, "README.md"), join(root, "link.md"));
    };
    const h = harness({ git: cloner(populate, calls) });
    const accepted = await h.intake.importGit("alice", { url: REPO_URL, ref: "release/1.2" });

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ url: REPO_URL, ref: "release/1.2" });
    expect(calls[0]?.destination.endsWith("/repo")).toBe(true);
    expect(accepted.material).toMatchObject({
      title: "repo",
      kind: "markdown",
      origin: "git",
      originUrl: REPO_URL,
      mime: "text/markdown",
    });
    expect(await storedText(h, "alice", "m1")).toBe(
      "# README.md\n\n# Readme\n\n# docs/guide.txt\n\nGuide body\n\n# src/main.ts\n\nexport const x = 1;\n\n",
    );
    expect(await readdir(scratchDir())).toEqual([]);
  });
});

describe("importGit refusals", () => {
  it("refuses refs that could be read as options or traversal, before cloning", async () => {
    const calls: CloneCall[] = [];
    const h = harness({ git: cloner(() => Promise.resolve(), calls) });
    for (const ref of ["-upload-pack=x", "a..b", "feat;rm", "x".repeat(201)]) {
      const error = await rejectionOf(() => h.intake.importGit("alice", { url: REPO_URL, ref }));
      expect(error.code, ref).toBe("git-url-not-allowed");
    }
    expect(calls).toEqual([]);
  });

  it("refuses non-https or credentialed addresses before cloning", async () => {
    const calls: CloneCall[] = [];
    const h = harness({ git: cloner(() => Promise.resolve(), calls) });
    for (const url of [
      "http://example.com/a.git",
      "git@example.com:a/b.git",
      "ssh://example.com/a.git",
      "file:///tmp/x",
      "https://user:pw@example.com/a.git",
      "not a url",
    ]) {
      const error = await rejectionOf(() => h.intake.importGit("alice", { url }));
      expect(error.code, url).toBe("git-url-not-allowed");
    }
    expect(calls).toEqual([]);
  });

  it("refuses a blocked repository address before cloning", async () => {
    const calls: CloneCall[] = [];
    const h = harness({ git: cloner(() => Promise.resolve(), calls), policy: blockAll });
    const error = await rejectionOf(() => h.intake.importGit("alice", { url: REPO_URL }));

    expect(error.code).toBe("url-blocked");
    expect(calls).toEqual([]);
  });
});

describe("importGit failures and limits", () => {
  it("refuses a repository without text files as empty and removes the clone", async () => {
    const h = harness({
      git: cloner((root) => writeTree(root, { "logo.png": new Uint8Array([0x00, 0x01, 0x02]) })),
    });
    const error = await rejectionOf(() => h.intake.importGit("alice", { url: REPO_URL }));

    expect(error.code).toBe("empty");
    expect(await readdir(scratchDir())).toEqual([]);
  });

  it("removes the clone when git fails", async () => {
    const failing: RepositoryCloner = {
      clone: () =>
        Promise.reject(new MaterialRejected("git-failed", "The repository could not be cloned.")),
    };
    const h = harness({ git: failing });
    const error = await rejectionOf(() => h.intake.importGit("alice", { url: REPO_URL }));

    expect(error.code).toBe("git-failed");
    expect(await readdir(scratchDir())).toEqual([]);
  });

  it("refuses a repository over the file-count cap instead of truncating it", async () => {
    const files = Object.fromEntries(
      Array.from({ length: GIT_MAX_FILES + 1 }, (_, index) => [`f${String(index)}.txt`, "x\n"]),
    );
    const h = harness({ git: cloner((root) => writeTree(root, files)) });
    const error = await rejectionOf(() => h.intake.importGit("alice", { url: REPO_URL }));

    expect(error.code).toBe("too-large");
    expect(h.rows.size).toBe(0);
  });

  it("refuses a repository over the byte cap instead of truncating it", async () => {
    const files = Object.fromEntries(
      Array.from({ length: 34 }, (_, index) => [
        `part${String(index)}.txt`,
        "a".repeat(GIT_MAX_FILE_BYTES),
      ]),
    );
    const h = harness({ git: cloner((root) => writeTree(root, files)) });
    const error = await rejectionOf(() => h.intake.importGit("alice", { url: REPO_URL }));

    expect(error.code).toBe("too-large");
    expect(h.rows.size).toBe(0);
  });
});
