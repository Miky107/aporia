import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { TARGETS } from "./adapters/drizzle/erasure-repository";

function tableKey(table: PgTable): string {
  const config = getTableConfig(table);
  return `${config.schema ?? "public"}.${config.name}`;
}

// Keys of the tables that the foreign keys of `table` point at.
function parentKeys(table: PgTable): string[] {
  return getTableConfig(table).foreignKeys.map((fk) => tableKey(fk.reference().foreignTable));
}

describe("erasure TARGETS", () => {
  it("lists every child before the parent it references", () => {
    const position = new Map(TARGETS.map((target, index) => [tableKey(target.table), index]));
    for (const target of TARGETS) {
      const key = tableKey(target.table);
      for (const parent of parentKeys(target.table)) {
        const parentIndex = position.get(parent);
        if (parentIndex !== undefined && parent !== key) {
          expect(position.get(key), `${key} must be erased before ${parent}`).toBeLessThan(
            parentIndex,
          );
        }
      }
    }
  });

  it("names each table once", () => {
    const names = TARGETS.map((target) => target.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("leaves review answers to the eraser function, since their DELETE is append-only", () => {
    expect(TARGETS.map((target) => target.name)).not.toContain("interaction.review_answers");
  });
});
