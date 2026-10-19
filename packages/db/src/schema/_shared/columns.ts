import type { HasDefault, IsPrimaryKey, NotNull } from "drizzle-orm";
import type { PgTimestampBuilderInitial, PgUUIDBuilderInitial } from "drizzle-orm/pg-core";
import { timestamp, uuid } from "drizzle-orm/pg-core";

// Shared column builders. Every timestamp is timestamptz (UTC on the wire).
type TimestampTzBuilder = PgTimestampBuilderInitial<string>;
type BitemporalColumns = {
  tValid: HasDefault<NotNull<TimestampTzBuilder>>;
  tInvalid: TimestampTzBuilder;
};

export const timestampTz = (name: string): TimestampTzBuilder =>
  timestamp(name, { withTimezone: true, mode: "date" });

export const uuidPrimaryKey = (): HasDefault<IsPrimaryKey<NotNull<PgUUIDBuilderInitial<"id">>>> =>
  uuid("id").primaryKey().defaultRandom();

export const createdAtColumn = (): HasDefault<NotNull<TimestampTzBuilder>> =>
  timestampTz("created_at").notNull().defaultNow();

// Bitemporal validity (ADR-018 section 6). See packages/db/README.md for why two
// timestamptz columns were chosen over a tstzrange.
// t_valid: instant from which the fact holds. t_invalid: instant it stopped holding, NULL = still valid.
export const bitemporalColumns = (): BitemporalColumns => ({
  tValid: timestampTz("t_valid").notNull().defaultNow(),
  tInvalid: timestampTz("t_invalid"),
});
