import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_MIGRATIONS_FOLDER } from "./migrate";

interface JournalEntry {
  readonly idx: number;
  readonly tag: string;
}

interface Journal {
  readonly entries: readonly JournalEntry[];
}

function readJournal(): Journal {
  const path = join(DEFAULT_MIGRATIONS_FOLDER, "meta", "_journal.json");
  return JSON.parse(readFileSync(path, "utf8")) as Journal;
}

describe("migrations folder", () => {
  it("lists the migrations in order", () => {
    const tags = readJournal().entries.map((entry) => entry.tag);
    // The journal grows with every wave, so pin the oldest entries by name and check that the rest are sequential.
    expect(tags.slice(0, 12)).toEqual([
      "0000_extensions",
      "0001_schema",
      "0002_hardening",
      "0003_graph_ai_layers",
      "0004_drop_legacy_mastery",
      "0005_contract_scope_unlocks_idx",
      "0006_graph_open_holds_idx",
      "0007_auth",
      "0008_thread_engine",
      "0009_jobs_queue",
      "0010_jobs_claim",
      "0011_privacy_lifecycle",
    ]);
    tags.forEach((tag, index) => {
      expect(tag.startsWith(`${String(index).padStart(4, "0")}_`)).toBe(true);
    });
  });

  it("has a SQL file for every journal entry", () => {
    for (const entry of readJournal().entries) {
      expect(existsSync(join(DEFAULT_MIGRATIONS_FOLDER, `${entry.tag}.sql`))).toBe(true);
    }
  });
});
