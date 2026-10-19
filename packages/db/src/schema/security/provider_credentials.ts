import { text, uuid } from "drizzle-orm/pg-core";
import { createdAtColumn, timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { security } from "../_shared/pg-schemas";

// encrypted_key holds ciphertext only; encryption and key management are out of scope (stub).
export const providerCredentials = security.table("provider_credentials", {
  id: uuidPrimaryKey(),
  userId: uuid("user_id").notNull(),
  provider: text("provider").notNull(),
  encryptedKey: text("encrypted_key").notNull(),
  createdAt: createdAtColumn(),
  lastValidatedAt: timestampTz("last_validated_at"),
});
