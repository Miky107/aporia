import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadSessions } from "./session-loader";

const SESSION = (id: string) => `id: ${id}\nturns:\n  - user: hello\n`;

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "sessions-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("loadSessions", () => {
  it("loads and validates each session file", async () => {
    await writeFile(join(dir, "b.yaml"), SESSION("second"));
    await writeFile(join(dir, "a.yaml"), SESSION("first"));
    const sessions = await loadSessions(dir);
    expect(sessions.map((session) => session.id)).toEqual(["first", "second"]);
    expect(sessions[0]?.turns[0]?.graders).toEqual(["field-match", "range"]);
  });

  it("returns no sessions when the folder is missing", async () => {
    expect(await loadSessions(join(dir, "missing"))).toEqual([]);
  });

  it("rejects two files that declare the same session id", async () => {
    await writeFile(join(dir, "a.yaml"), SESSION("same"));
    await writeFile(join(dir, "b.yaml"), SESSION("same"));
    await expect(loadSessions(dir)).rejects.toThrow("Duplicate golden session id same");
  });

  it("rejects an invalid session file", async () => {
    await writeFile(join(dir, "bad.yaml"), "id: Bad\nturns: []\n");
    await expect(loadSessions(dir)).rejects.toThrow(/Invalid contract file/);
  });
});
