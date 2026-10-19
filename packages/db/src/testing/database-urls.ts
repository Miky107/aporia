// Connection strings published by the global setup to every test file.
export interface TestDatabaseUrls {
  // Superuser: runs migrations, seeds data, and bypasses RLS (used for trigger tests).
  readonly adminUrl: string;
  // Login role that inherits aporia_app: subject to RLS, like production.
  readonly appUrl: string;
}
