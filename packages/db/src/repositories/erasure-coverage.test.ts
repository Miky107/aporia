import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { is } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import * as schema from "../schema";
import { ERASURE_COVERAGE, SHARED_REFERENCE_ALLOW_LIST } from "./erasure-coverage";

// Columns that hold an account or learner identity. created_by is included because knowledge.knowledge_nodes uses it
// for the author of an account-created node.
const OWNER_COLUMNS = new Set(["user_id", "learner_id", "owner_id", "created_by"]);
// Foreign-key targets that tie a row to a person, even when the referencing table has no owner column of its own.
const PERSON_TABLES = new Set(["learner.learners", "auth.users"]);

interface TableFacts {
  readonly key: string;
  readonly ownerColumns: readonly string[];
  readonly personForeignKeys: readonly string[];
  readonly foreignKeys: readonly string[];
}

function tableFacts(): readonly TableFacts[] {
  const values: unknown[] = Object.values(schema);
  const tables = values.filter((value): value is PgTable => is(value, PgTable));
  return tables.map((table) => {
    const config = getTableConfig(table);
    const key = `${config.schema ?? "public"}.${config.name}`;
    const foreignKeys = config.foreignKeys.map((fk) => {
      const target = getTableConfig(fk.reference().foreignTable);
      return `${target.schema ?? "public"}.${target.name}`;
    });
    return {
      key,
      ownerColumns: config.columns
        .map((column) => column.name)
        .filter((name) => OWNER_COLUMNS.has(name)),
      personForeignKeys: foreignKeys.filter((target) => PERSON_TABLES.has(target)),
      foreignKeys,
    };
  });
}

const facts = tableFacts();
const schemaKeys = new Set(facts.map((table) => table.key));
const personal = facts.filter(
  (table) => table.ownerColumns.length > 0 || table.personForeignKeys.length > 0,
);

describe("account erasure coverage (ADR-025)", () => {
  it("reads the real schema", () => {
    expect(schemaKeys.size).toBeGreaterThanOrEqual(65);
    expect(personal.length).toBeGreaterThan(0);
  });

  it("registers every table that has an owner column or a learner or account foreign key", () => {
    const unregistered = personal
      .filter((table) => !(table.key in ERASURE_COVERAGE))
      .map((table) => table.key);
    expect(unregistered).toEqual([]);
  });

  it("never allow-lists a table with an owner column or a person foreign key", () => {
    const allowedButPersonal = SHARED_REFERENCE_ALLOW_LIST.filter((key) =>
      personal.some((table) => table.key === key),
    );
    expect(allowedButPersonal).toEqual([]);
  });

  it("classifies every schema table as registered or allow-listed", () => {
    const unclassified = [...schemaKeys].filter(
      (key) => !(key in ERASURE_COVERAGE) && !SHARED_REFERENCE_ALLOW_LIST.includes(key),
    );
    expect(unclassified).toEqual([]);
  });

  it("has no registry or allow-list entries for tables that no longer exist", () => {
    const stale = [...Object.keys(ERASURE_COVERAGE), ...SHARED_REFERENCE_ALLOW_LIST].filter(
      (key) => !schemaKeys.has(key),
    );
    expect(stale).toEqual([]);
  });
});

describe("account erasure registry rules (ADR-025)", () => {
  it("keeps the registry and the allow-list disjoint", () => {
    const overlap = SHARED_REFERENCE_ALLOW_LIST.filter((key) => key in ERASURE_COVERAGE);
    expect(overlap).toEqual([]);
  });

  it("points every cascade entry at a registered parent that exists", () => {
    const broken = Object.entries(ERASURE_COVERAGE)
      .filter(([, entry]) => entry.strategy === "cascade")
      .filter(([, entry]) => entry.parent === undefined || !schemaKeys.has(entry.parent))
      .map(([key]) => key);
    expect(broken).toEqual([]);
  });

  it("gives every entry a non-empty note", () => {
    const blank = Object.entries(ERASURE_COVERAGE)
      .filter(([, entry]) => entry.note.trim().length === 0)
      .map(([key]) => key);
    expect(blank).toEqual([]);
  });

  it("keeps append-only tables on the function or guarded path only", () => {
    const appendOnly = [
      "interaction.events",
      "interaction.moments",
      "project.artifact_versions",
      "project.protocol_snapshots",
    ];
    const strategies = Object.fromEntries(
      appendOnly.map((key) => [key, ERASURE_COVERAGE[key]?.strategy]),
    );
    expect(strategies).toEqual({
      "interaction.events": "function",
      "interaction.moments": "function",
      "project.artifact_versions": "function",
      "project.protocol_snapshots": "function",
    });
  });
});
