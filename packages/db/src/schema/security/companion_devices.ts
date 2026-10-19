import { text, uuid } from "drizzle-orm/pg-core";
import { timestampTz, uuidPrimaryKey } from "../_shared/columns";
import { security } from "../_shared/pg-schemas";

export const companionDevices = security.table("companion_devices", {
  id: uuidPrimaryKey(),
  userId: uuid("user_id").notNull(),
  name: text("name").notNull(),
  publicKey: text("public_key").notNull(),
  lastSeenAt: timestampTz("last_seen_at"),
});
