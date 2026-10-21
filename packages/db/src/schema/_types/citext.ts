import { customType } from "drizzle-orm/pg-core";

// Case-insensitive text (citext extension, created in the 0007 migration). Used for account emails.
export const citext = customType<{ data: string; driverData: string }>({
  dataType: () => "citext",
});
