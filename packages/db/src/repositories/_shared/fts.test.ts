import { PgDialect, pgTable, text } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { normalizeSearchQuery, plainQuery, summaryTextVector, threadTitleVector } from "./fts";

const dialect = new PgDialect();
const threads = pgTable("threads", { title: text("title") });
const summaries = pgTable("thread_summaries", { text: text("text") });

describe("normalizeSearchQuery", () => {
  it("trims and collapses whitespace", () => {
    expect(normalizeSearchQuery("  derivadas   de  orden 2 ")).toBe("derivadas de orden 2");
  });

  it("turns control characters, including NUL, into spaces", () => {
    expect(normalizeSearchQuery("a\u0000b\tc")).toBe("a b c");
  });

  it("rejects empty and oversized queries", () => {
    expect(() => normalizeSearchQuery("   ")).toThrow(RangeError);
    expect(() => normalizeSearchQuery("x".repeat(201))).toThrow(RangeError);
    expect(normalizeSearchQuery("x".repeat(200))).toHaveLength(200);
  });
});

describe("full-text expressions", () => {
  it("renders the thread title vector exactly as the GIN index expression", () => {
    const query = dialect.sqlToQuery(threadTitleVector(threads.title));

    expect(query.sql).toContain("to_tsvector('simple', coalesce(");
    expect(query.sql).toContain(", '')");
  });

  it("renders the summary vector with the literal 'simple' config", () => {
    const query = dialect.sqlToQuery(summaryTextVector(summaries.text));

    expect(query.sql).toContain("to_tsvector('simple', ");
  });

  it("binds the query as a parameter inside plainto_tsquery with the literal config", () => {
    const query = dialect.sqlToQuery(plainQuery("cadena"));

    expect(query.sql).toContain("plainto_tsquery('simple', ");
    expect(query.params).toEqual(["cadena"]);
  });
});
