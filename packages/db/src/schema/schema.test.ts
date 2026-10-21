import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import * as schema from "./index";

const PG_SCHEMAS = [
  "knowledge",
  "learner",
  "project",
  "interaction",
  "security",
  "ai",
  "graph",
  "auth",
  "materials",
];

function allTables(): PgTable[] {
  const values: unknown[] = Object.values(schema);
  return values.filter((value): value is PgTable => is(value, PgTable));
}

function describeTable(table: PgTable): string {
  const config = getTableConfig(table);
  const header = `${config.schema ?? "public"}.${config.name}`;
  const columns = config.columns.map(
    (column) => `  ${column.name} ${column.getSQLType()}${column.notNull ? " not null" : ""}`,
  );
  return [header, ...columns].join("\n");
}

describe("schema definitions", () => {
  it("declares the 69 tables (SPEC-14, ADR-018/ADR-024, R-10 graph and ai layers, ADR-036 concept links and curriculum, ADR-037 auth, ADR-025 privacy, notebook and review tables, materials, challenges, slow layers)", () => {
    expect(allTables()).toHaveLength(69);
  });

  it("places every table in one of the nine pg schemas", () => {
    const owners = new Set(allTables().map((table) => getTableConfig(table).schema));
    for (const owner of owners) {
      expect(PG_SCHEMAS).toContain(owner);
    }
  });

  it("keeps table names unique within their pg schema", () => {
    const keys = allTables().map((table) => {
      const config = getTableConfig(table);
      return `${config.schema ?? "public"}.${config.name}`;
    });
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("matches the committed column snapshot", () => {
    const description = allTables().map(describeTable).sort().join("\n");
    expect(description).toMatchSnapshot();
  });
});
