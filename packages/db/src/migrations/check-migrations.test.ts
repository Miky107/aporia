// Unit tests for the destructive-migration gate in tools/check-migrations.mjs. They run in
// `pnpm test` (turbo, packages/db) and never read the real migrations folder.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BASELINE,
  checkMigrationDirectory,
  checkMigrations,
  checkNames,
  classifyMigration,
  formatViolations,
  listDestructiveStatements,
  readDestructiveReasons,
  readMigrationEntries,
  runSelfCheck,
  splitStatements,
  stripSqlNoise,
} from "../../../../tools/check-migrations.mjs";

const MARKER = "-- aporia:destructive-ok: old column unused since release 2.4";
const file = (name: string, sql: string) => ({ name, sql });

describe("stripSqlNoise", () => {
  it("removes line and block comments", () => {
    expect(stripSqlNoise("-- DROP TABLE a\nSELECT 1; /* TRUNCATE t */")).not.toMatch(
      /DROP|TRUNCATE/,
    );
  });

  it("blanks the contents of string literals, including doubled quotes and E-strings", () => {
    const sql = "INSERT INTO t VALUES ('it''s DELETE FROM u', E'x\\' TRUNCATE');";
    expect(stripSqlNoise(sql)).toBe("INSERT INTO t VALUES ('', '');");
  });

  it("does not treat a comment marker inside a string as a comment", () => {
    expect(stripSqlNoise("SELECT '--'; DROP TABLE a;")).toContain("DROP TABLE a");
  });

  it("blanks dollar-quoted bodies, tagged or not", () => {
    expect(stripSqlNoise("AS $$ DELETE FROM a $$ AS $fn$ DROP TABLE b $fn$")).not.toMatch(
      /DELETE|DROP/,
    );
  });
});

describe("splitStatements", () => {
  it("splits on semicolons and normalizes whitespace", () => {
    expect(splitStatements("CREATE  TABLE a\n(id int);\n\n  \n;SELECT 1;")).toEqual([
      "CREATE TABLE a (id int)",
      "SELECT 1",
    ]);
  });
});

describe("listDestructiveStatements", () => {
  it.each([
    ["DROP TABLE a;", "DROP TABLE"],
    ["drop table if exists a;", "DROP TABLE"],
    ["ALTER TABLE t DROP COLUMN c;", "DROP COLUMN"],
    ["ALTER TABLE t DROP c;", "DROP COLUMN"],
    ["ALTER TABLE t DROP IF EXISTS c;", "DROP COLUMN"],
    ["DROP TYPE mood;", "DROP TYPE"],
    ["DROP SCHEMA s CASCADE;", "DROP SCHEMA"],
    ["DROP INDEX CONCURRENTLY i;", "DROP INDEX"],
    ["ALTER TABLE t RENAME TO u;", "RENAME TO"],
    ["ALTER TABLE t RENAME COLUMN c TO d;", "RENAME COLUMN"],
    ["ALTER TABLE t RENAME c TO d;", "RENAME COLUMN"],
    ["ALTER TABLE t ALTER COLUMN c TYPE bigint;", "ALTER COLUMN ... TYPE"],
    ["ALTER TABLE t ALTER c SET DATA TYPE bigint;", "ALTER COLUMN ... TYPE"],
    ["ALTER TABLE t ALTER COLUMN c SET NOT NULL;", "SET NOT NULL"],
    ["TRUNCATE t;", "TRUNCATE"],
    ["DELETE FROM t WHERE id = 1;", "DELETE FROM"],
  ])("flags %s as %s", (sql, rule) => {
    expect(listDestructiveStatements(sql).map((s) => s.rule)).toEqual([rule]);
  });

  it.each([
    "CREATE TABLE a (id int);",
    "ALTER TABLE t ADD COLUMN c int NOT NULL DEFAULT 0;",
    "ALTER TABLE t DROP CONSTRAINT c;",
    "ALTER TABLE t ALTER COLUMN c DROP NOT NULL;",
    "ALTER TABLE t ALTER COLUMN c DROP DEFAULT;",
    "ON DELETE CASCADE",
    "CREATE INDEX i ON t (c);",
  ])("accepts additive or constraint-only statement %s", (sql) => {
    expect(listDestructiveStatements(sql)).toEqual([]);
  });

  it("reports each distinct rule once per statement", () => {
    expect(listDestructiveStatements("ALTER TABLE t DROP COLUMN a")).toHaveLength(1);
  });

  it("reports the statement text it matched", () => {
    expect(listDestructiveStatements("SELECT 1; TRUNCATE t;")).toEqual([
      { rule: "TRUNCATE", statement: "TRUNCATE t" },
    ]);
  });
});

describe("readDestructiveReasons", () => {
  it("returns the trimmed reason of every marker line", () => {
    expect(readDestructiveReasons(`${MARKER}\nDROP TABLE a;`)).toEqual([
      "old column unused since release 2.4",
    ]);
  });

  it("returns an empty string for a marker without a reason", () => {
    expect(readDestructiveReasons("-- aporia:destructive-ok:   \nDROP TABLE a;")).toEqual([""]);
  });

  it("ignores the marker text when it is not on its own comment line", () => {
    expect(readDestructiveReasons("SELECT 'aporia:destructive-ok: nope';")).toEqual([]);
  });
});

describe("classifyMigration", () => {
  it("passes a destructive file that carries a reason", () => {
    expect(classifyMigration(file("0007_a.sql", `${MARKER}\nDROP TABLE a;`))).toEqual([]);
  });

  it("fails a destructive file without a marker", () => {
    expect(classifyMigration(file("0007_a.sql", "DROP TABLE a;"))).toEqual([
      { file: "0007_a.sql", rule: "DROP TABLE", detail: "DROP TABLE a" },
    ]);
  });

  it("reports a malformed marker even when nothing else is wrong", () => {
    const violations = classifyMigration(
      file("0007_a.sql", "-- aporia:destructive-ok:\nSELECT 1;"),
    );
    expect(violations.map((v) => v.rule)).toEqual(["destructive-ok marker"]);
  });

  it("does not scan grandfathered baseline files", () => {
    expect(classifyMigration(file("0004_drop_legacy_mastery.sql", "DROP TABLE a;"))).toEqual([]);
  });

  it("keeps the baseline list at migrations 0000 through 0006", () => {
    expect(BASELINE).toHaveLength(7);
    expect(BASELINE[0]).toBe("0000_extensions.sql");
    expect(BASELINE[6]).toBe("0006_graph_open_holds_idx.sql");
  });
});

describe("checkNames", () => {
  it("accepts contiguous numbers after the baseline", () => {
    expect(checkNames(["0006_x.sql", "0007_a.sql", "0008_b_c.sql"])).toEqual([]);
  });

  it.each(["0007_Upper.sql", "0007-dash.sql", "007_short.sql", "0007_a.txt", "0007_a.sql.bak"])(
    "rejects the file name %s",
    (name) => {
      expect(checkNames([name]).map((v) => v.rule)).toEqual(["file name"]);
    },
  );

  it("reports duplicate numbers with every file that uses them", () => {
    const [violation] = checkNames(["0007_a.sql", "0007_b.sql"]);
    expect(violation).toMatchObject({ rule: "duplicate number", file: "0007_a.sql, 0007_b.sql" });
  });

  it("reports the missing numbers in a gap after 0006", () => {
    const [violation] = checkNames(["0007_a.sql", "0010_b.sql"]);
    expect(violation).toMatchObject({ rule: "gap", detail: "missing 0008, 0009" });
  });

  it("does not treat missing baseline numbers as a gap", () => {
    expect(checkNames(["0002_hardening.sql", "0007_a.sql"]).map((v) => v.rule)).toEqual([]);
  });
});

describe("checkMigrations and formatViolations", () => {
  it("combines name and content rules across files", () => {
    const violations = checkMigrations([
      file("0007_a.sql", "DROP TABLE a;"),
      file("0008_b.sql", `${MARKER}\nTRUNCATE b;`),
    ]);
    expect(violations.map((v) => v.rule)).toEqual(["DROP TABLE"]);
  });

  it("formats one line per violation with the file name", () => {
    const text = formatViolations([{ file: "0007_a.sql", rule: "TRUNCATE", detail: "TRUNCATE t" }]);
    expect(text).toBe("  0007_a.sql: TRUNCATE: TRUNCATE t");
  });
});

describe("directory reading and self-check", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "aporia-migrations-test-"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("reads only files, in name order, and skips subfolders such as meta", () => {
    writeFileSync(join(root, "0007_b.sql"), "SELECT 2;");
    writeFileSync(join(root, "0007_a.sql"), "SELECT 1;");
    mkdirSync(join(root, "meta"));
    expect(readMigrationEntries(root).map((entry) => entry.name)).toEqual([
      "0007_a.sql",
      "0007_b.sql",
    ]);
  });

  it("checks a fixture directory end to end", () => {
    writeFileSync(join(root, "0007_a.sql"), "DROP TABLE a;");
    expect(checkMigrationDirectory(root).map((v) => v.rule)).toEqual(["DROP TABLE"]);
  });

  it("passes the CLI self-check on temporary fixtures", () => {
    expect(runSelfCheck()).toEqual([]);
  });
});
