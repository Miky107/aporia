import type { PgCustomColumnBuilder } from "drizzle-orm/pg-core";
import { customType } from "drizzle-orm/pg-core";

// Embedding dimension fixed by SPEC-14 (source_spans.embedding, graph_nodes.embedding).
export const EMBEDDING_DIMENSIONS = 1024;

export type Embedding = number[];

// Serialises a number array to the pgvector text literal, e.g. "[0.1,0.2]".
export function toVectorLiteral(values: readonly number[]): string {
  if (values.length !== EMBEDDING_DIMENSIONS) {
    throw new RangeError(
      `embedding must have ${String(EMBEDDING_DIMENSIONS)} dimensions, got ${String(values.length)}`,
    );
  }
  return `[${values.join(",")}]`;
}

// Parses the pgvector text literal back into numbers.
export function parseVectorLiteral(literal: string): Embedding {
  const body = literal.trim().replace(/^\[/, "").replace(/\]$/, "");
  return body === "" ? [] : body.split(",").map((part) => Number(part));
}

const vectorType = customType<{
  data: Embedding;
  driverData: string;
  config: { dimensions: number };
}>({
  dataType: (config) => `vector(${String(config?.dimensions ?? EMBEDDING_DIMENSIONS)})`,
  toDriver: toVectorLiteral,
  fromDriver: parseVectorLiteral,
});

// vector(1024) column helper. Use this instead of raw customType calls.
type EmbeddingColumnBuilder = PgCustomColumnBuilder<{
  name: string;
  dataType: "custom";
  columnType: "PgCustomColumn";
  data: Embedding;
  driverParam: string;
  enumValues: undefined;
}>;

export const embedding1024 = (name: string): EmbeddingColumnBuilder =>
  vectorType(name, { dimensions: EMBEDDING_DIMENSIONS });
