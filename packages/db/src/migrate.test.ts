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
    expect(tags).toEqual([
      "0000_extensions",
      "0001_schema",
      "0002_hardening",
      "0003_graph_ai_layers",
      "0004_drop_legacy_mastery",
      "0005_contract_scope_unlocks_idx",
      "0006_graph_open_holds_idx",
    ]);
  });

  it("has a SQL file for every journal entry", () => {
    for (const entry of readJournal().entries) {
      expect(existsSync(join(DEFAULT_MIGRATIONS_FOLDER, `${entry.tag}.sql`))).toBe(true);
    }
  });
});
