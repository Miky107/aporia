// Destructive-migration gate for packages/db/migrations (ADR-033 §4: expand/contract).
// Pure checks (classify a file, list violations) plus a thin CLI.
//   node tools/check-migrations.mjs               checks the real migrations folder
//   node tools/check-migrations.mjs --self-check  proves the rules on temporary fixtures
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Migrations 0000 through 0006 predate the gate. They are history: never edited and never
// scanned for destructive statements. Their names and numbers are still validated.
export const BASELINE = Object.freeze([
  "0000_extensions.sql",
  "0001_schema.sql",
  "0002_hardening.sql",
  "0003_graph_ai_layers.sql",
  "0004_drop_legacy_mastery.sql",
  "0005_contract_scope_unlocks_idx.sql",
  "0006_graph_open_holds_idx.sql",
]);

export const FIRST_CHECKED_NUMBER = 7;
export const NAME_PATTERN = /^\d{4}_[a-z0-9_]+\.sql$/;
const NUMBER_PREFIX = /^(\d{4})_/;
const MARKER_LINE = /^[ \t]*--[ \t]*aporia:destructive-ok:(.*)$/gm;
const MARKER_RULE = "destructive-ok marker";

// Tokens that carry no SQL structure: comments, string literals, quoted identifiers and
// dollar-quoted bodies. Matched left to right, so a '--' inside a string is not a comment.
const NOISE =
  /--[^\n]*|\/\*[\s\S]*?\*\/|\b[eE]'(?:[^'\\]|\\[\s\S]|'')*'|'(?:[^']|'')*'|"(?:[^"]|"")*"|\$([A-Za-z_]\w*)?\$[\s\S]*?\$\1\$/g;

// Each rule is tested against one normalized statement (comments and literals removed).
// Implicit forms (ALTER TABLE t DROP c, ALTER TABLE t RENAME c TO d) are included because
// Postgres accepts them as column operations.
export const DESTRUCTIVE_RULES = Object.freeze([
  { rule: "DROP TABLE", pattern: /\bDROP\s+TABLE\b/i },
  { rule: "DROP COLUMN", pattern: /\bDROP\s+COLUMN\b/i },
  {
    rule: "DROP COLUMN",
    pattern:
      /^ALTER\s+TABLE\b.*\bDROP\s+(?!(?:CONSTRAINT|DEFAULT|NOT|IDENTITY|EXPRESSION|COLUMN)\b)/i,
  },
  { rule: "DROP TYPE", pattern: /\bDROP\s+TYPE\b/i },
  { rule: "DROP SCHEMA", pattern: /\bDROP\s+SCHEMA\b/i },
  { rule: "DROP INDEX", pattern: /\bDROP\s+INDEX\b/i },
  { rule: "RENAME TO", pattern: /\bRENAME\s+TO\b/i },
  { rule: "RENAME COLUMN", pattern: /\bRENAME\s+COLUMN\b/i },
  {
    rule: "RENAME COLUMN",
    pattern: /^ALTER\s+TABLE\b.*\bRENAME\s+(?!(?:TO|COLUMN|CONSTRAINT)\b)\S+\s+TO\b/i,
  },
  {
    rule: "ALTER COLUMN ... TYPE",
    pattern: /\bALTER\s+(?:COLUMN\s+)?\S+\s+(?:SET\s+DATA\s+)?TYPE\b/i,
  },
  { rule: "SET NOT NULL", pattern: /\bSET\s+NOT\s+NULL\b/i },
  { rule: "TRUNCATE", pattern: /\bTRUNCATE\b/i },
  { rule: "DELETE FROM", pattern: /\bDELETE\s+FROM\b/i },
]);

// Comments become a space; quoted identifiers keep their quotes; string and dollar bodies become ''.
const blankToken = (token) => {
  if (token.startsWith("--") || token.startsWith("/*")) return " ";
  if (token.startsWith('"')) return '""';
  return "''";
};

export function stripSqlNoise(sql) {
  return sql.replace(NOISE, blankToken);
}

export function splitStatements(sql) {
  return stripSqlNoise(sql)
    .split(";")
    .map((statement) => statement.replace(/\s+/g, " ").trim())
    .filter((statement) => statement.length > 0);
}

// Reasons of every `-- aporia:destructive-ok:` line. An empty string means a malformed marker.
export function readDestructiveReasons(sql) {
  return [...sql.matchAll(MARKER_LINE)].map((match) => (match[1] ?? "").trim());
}

export function listDestructiveStatements(sql) {
  return splitStatements(sql).flatMap((statement) =>
    [
      ...new Set(
        DESTRUCTIVE_RULES.filter(({ pattern }) => pattern.test(statement)).map(({ rule }) => rule),
      ),
    ].map((rule) => ({ rule, statement: statement.slice(0, 160) })),
  );
}

const malformedMarkerViolations = (file, reasons) =>
  reasons.some((reason) => reason === "")
    ? [
        {
          file,
          rule: MARKER_RULE,
          detail: "missing reason; write '-- aporia:destructive-ok: <reason>'",
        },
      ]
    : [];

// One file in, its violations out. Baseline files skip the destructive scan.
export function classifyMigration({ name, sql }) {
  const reasons = readDestructiveReasons(sql);
  const markerViolations = malformedMarkerViolations(name, reasons);
  if (BASELINE.includes(name) || reasons.some((reason) => reason !== "")) return markerViolations;
  const destructive = listDestructiveStatements(sql).map(({ rule, statement }) => ({
    file: name,
    rule,
    detail: statement,
  }));
  return [...markerViolations, ...destructive];
}

const numberOf = (name) => {
  const prefix = NUMBER_PREFIX.exec(name)?.[1];
  return prefix === undefined ? null : Number(prefix);
};

const pad = (number) => String(number).padStart(4, "0");

const nameViolations = (names) =>
  names
    .filter((name) => !NAME_PATTERN.test(name))
    .map((name) => ({
      file: name,
      rule: "file name",
      detail: "must match ^\\d{4}_[a-z0-9_]+\\.sql$",
    }));

function duplicateViolations(names) {
  const byNumber = new Map();
  for (const name of names) {
    const number = numberOf(name);
    if (number !== null) byNumber.set(number, [...(byNumber.get(number) ?? []), name]);
  }
  return [...byNumber]
    .filter(([, group]) => group.length > 1)
    .map(([number, group]) => ({
      file: group.join(", "),
      rule: "duplicate number",
      detail: `${pad(number)} is used by ${group.length} files`,
    }));
}

function gapViolations(names) {
  const present = new Set(
    names.map(numberOf).filter((n) => n !== null && n >= FIRST_CHECKED_NUMBER),
  );
  if (present.size === 0) return [];
  const last = Math.max(...present);
  const missing = Array.from(
    { length: last - FIRST_CHECKED_NUMBER + 1 },
    (_, i) => FIRST_CHECKED_NUMBER + i,
  ).filter((number) => !present.has(number));
  return missing.length === 0
    ? []
    : [{ file: "(numbering)", rule: "gap", detail: `missing ${missing.map(pad).join(", ")}` }];
}

// Name, duplicate-number and gap rules over the list of file names.
export function checkNames(names) {
  return [...nameViolations(names), ...duplicateViolations(names), ...gapViolations(names)];
}

export function checkMigrations(entries) {
  return [...checkNames(entries.map((entry) => entry.name)), ...entries.flatMap(classifyMigration)];
}

export function readMigrationEntries(dir) {
  return readdirSync(dir)
    .filter((name) => statSync(join(dir, name)).isFile())
    .sort()
    .map((name) => ({ name, sql: readFileSync(join(dir, name), "utf8") }));
}

export function checkMigrationDirectory(dir) {
  return checkMigrations(readMigrationEntries(dir));
}

export function formatViolations(violations) {
  return violations.map(({ file, rule, detail }) => `  ${file}: ${rule}: ${detail}`).join("\n");
}

// Fixtures live in a temporary directory, so the self-check never reads the repository.
// `expect` lists the distinct rules that must fire; an empty list means the folder must pass.
const SELF_CHECK_CASES = [
  {
    name: "additive migration passes",
    files: { "0007_add_table.sql": "CREATE TABLE a (id int);" },
    expect: [],
  },
  { name: "DROP TABLE fails", files: { "0007_a.sql": "DROP TABLE a;" }, expect: ["DROP TABLE"] },
  {
    name: "DROP TABLE with a reason passes",
    files: {
      "0007_a.sql":
        "-- aporia:destructive-ok: table unused since v2 release\nDROP TABLE IF EXISTS a;",
    },
    expect: [],
  },
  {
    name: "marker without reason is reported",
    files: { "0007_a.sql": "-- aporia:destructive-ok:\nDROP TABLE a;" },
    expect: ["destructive-ok marker", "DROP TABLE"],
  },
  {
    name: "keywords in comments and literals pass",
    files: {
      "0007_a.sql":
        "-- DROP TABLE a;\nINSERT INTO t VALUES ('DELETE FROM u; TRUNCATE');\n/* SET NOT NULL */ SELECT 1;",
    },
    expect: [],
  },
  {
    name: "dollar-quoted function body passes",
    files: {
      "0007_a.sql":
        "CREATE FUNCTION f() RETURNS trigger AS $$ BEGIN DELETE FROM a; RETURN NULL; END $$ LANGUAGE plpgsql;",
    },
    expect: [],
  },
  {
    name: "implicit column drop fails",
    files: { "0007_a.sql": "ALTER TABLE t DROP old_col;" },
    expect: ["DROP COLUMN"],
  },
  {
    name: "ALTER COLUMN TYPE fails",
    files: { "0007_a.sql": "ALTER TABLE t ALTER COLUMN c SET DATA TYPE bigint;" },
    expect: ["ALTER COLUMN ... TYPE"],
  },
  {
    name: "SET NOT NULL fails",
    files: { "0007_a.sql": "ALTER TABLE t ALTER COLUMN c SET NOT NULL;" },
    expect: ["SET NOT NULL"],
  },
  {
    name: "implicit column rename fails",
    files: { "0007_a.sql": "ALTER TABLE t RENAME c TO d;" },
    expect: ["RENAME COLUMN"],
  },
  {
    name: "DROP CONSTRAINT and DROP NOT NULL pass",
    files: {
      "0007_a.sql": "ALTER TABLE t DROP CONSTRAINT c; ALTER TABLE t ALTER COLUMN c DROP NOT NULL;",
    },
    expect: [],
  },
  { name: "TRUNCATE fails", files: { "0007_a.sql": "truncate table t;" }, expect: ["TRUNCATE"] },
  {
    name: "DELETE FROM fails",
    files: { "0007_a.sql": "delete from t where true;" },
    expect: ["DELETE FROM"],
  },
  {
    name: "baseline file is not scanned",
    files: { "0000_extensions.sql": "DROP TABLE x;" },
    expect: [],
  },
  {
    name: "bad file name fails",
    files: { "0007_Bad-Name.sql": "SELECT 1;" },
    expect: ["file name"],
  },
  {
    name: "duplicate number fails",
    files: { "0007_a.sql": "SELECT 1;", "0007_b.sql": "SELECT 2;" },
    expect: ["duplicate number"],
  },
  {
    name: "gap after 0006 fails",
    files: { "0007_a.sql": "SELECT 1;", "0009_b.sql": "SELECT 2;" },
    expect: ["gap"],
  },
];

const distinctRules = (violations) =>
  JSON.stringify([...new Set(violations.map((v) => v.rule))].sort());

function runCase(root, index, testCase) {
  const dir = join(root, `case-${index}`);
  mkdirSync(dir);
  for (const [name, sql] of Object.entries(testCase.files)) writeFileSync(join(dir, name), sql);
  const actual = distinctRules(checkMigrationDirectory(dir));
  const expected = distinctRules(testCase.expect.map((rule) => ({ rule })));
  return actual === expected ? [] : [`${testCase.name}: expected ${expected}, got ${actual}`];
}

// Returns the failed fixture descriptions; an empty array means every rule behaves as declared.
export function runSelfCheck() {
  const root = mkdtempSync(join(tmpdir(), "aporia-migrations-"));
  try {
    return SELF_CHECK_CASES.flatMap((testCase, index) => runCase(root, index, testCase));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const REPO_MIGRATIONS = fileURLToPath(new URL("../packages/db/migrations", import.meta.url));

function runRepositoryCheck() {
  const entries = readMigrationEntries(REPO_MIGRATIONS);
  const violations = checkMigrations(entries);
  if (violations.length === 0) {
    console.log(`migrations-check ok (${entries.length} files)`);
    return 0;
  }
  console.error(`migrations-check failed:\n${formatViolations(violations)}`);
  return 1;
}

function runSelfCheckReport() {
  const failures = runSelfCheck();
  if (failures.length === 0) {
    console.log(`migrations-check self-check ok (${SELF_CHECK_CASES.length} fixtures)`);
    return 0;
  }
  console.error(
    `migrations-check self-check failed:\n${failures.map((line) => `  ${line}`).join("\n")}`,
  );
  return 1;
}

function isEntrypoint() {
  const script = process.argv[1];
  return script !== undefined && fileURLToPath(import.meta.url) === resolve(script);
}

if (isEntrypoint()) {
  process.exitCode = process.argv.includes("--self-check")
    ? runSelfCheckReport()
    : runRepositoryCheck();
}
