import { type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

// Full-text search expressions. They must match the GIN index expressions in migration 0014 exactly, so the
// 'simple' config is written as a literal here and not as a bound parameter; a parameter would not use the index.
const SEARCH_QUERY_MAX = 200;

export function normalizeSearchQuery(raw: string): string {
  // Control characters (including NUL, which Postgres text rejects) become spaces before whitespace is collapsed.
  const cleaned = raw
    .replace(/\p{Cc}/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
  if (cleaned.length === 0) {
    throw new RangeError("search query must not be empty");
  }
  if (cleaned.length > SEARCH_QUERY_MAX) {
    throw new RangeError(`search query must be at most ${String(SEARCH_QUERY_MAX)} characters`);
  }
  return cleaned;
}

export function threadTitleVector(title: AnyPgColumn): SQL {
  return sql`to_tsvector('simple', coalesce(${title}, ''))`;
}

export function summaryTextVector(text: AnyPgColumn): SQL {
  return sql`to_tsvector('simple', ${text})`;
}

export function plainQuery(query: string): SQL {
  return sql`plainto_tsquery('simple', ${query})`;
}
