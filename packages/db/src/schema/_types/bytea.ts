import { customType } from "drizzle-orm/pg-core";

// Raw bytes. Used for SHA-256 digests of opaque tokens (ADR-037): plaintext tokens are never stored.
export const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => "bytea",
});
