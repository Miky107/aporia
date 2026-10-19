import { customType } from "drizzle-orm/pg-core";

// Full-text search vector (knowledge.source_spans.tsv, GIN index in the hand-written migration).
export const tsvector = customType<{ data: string; driverData: string }>({
  dataType: () => "tsvector",
});
