import { createClient } from "../client";

export const APP_LOGIN_ROLE = "aporia_test_login";
const APP_LOGIN_PASSWORD = "aporia_test_login_password";

// Creates a LOGIN role that inherits aporia_app (NOBYPASSRLS), so RLS applies to test queries.
export async function provisionAppLogin(adminUrl: string): Promise<string> {
  const admin = createClient(adminUrl, { maxConnections: 1 });
  try {
    await admin.sql.unsafe(
      `CREATE ROLE ${APP_LOGIN_ROLE} LOGIN PASSWORD '${APP_LOGIN_PASSWORD}' IN ROLE aporia_app`,
    );
  } finally {
    await admin.close();
  }
  const url = new URL(adminUrl);
  url.username = APP_LOGIN_ROLE;
  url.password = APP_LOGIN_PASSWORD;
  return url.toString();
}
