export const DATABASE_URL_ENV = "DATABASE_URL";

// Reads the connection string from the environment; fails fast instead of connecting to a default host.
export function readDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const url = env[DATABASE_URL_ENV];
  if (url === undefined || url.trim() === "") {
    throw new Error(`${DATABASE_URL_ENV} is not set. Export it before running this command.`);
  }
  return url;
}
