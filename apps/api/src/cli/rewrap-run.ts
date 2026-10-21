import { parseArgs } from "node:util";
import type { AporiaDriverDb, DbDriver } from "@aporia/db";
import { loadConfig, type AppConfig, type EnvSource } from "../config.js";
import { resolveDbKeyring, type Keyring } from "../infrastructure/crypto/keyring.js";
import type { RewrapReport } from "../infrastructure/db/credential-vault.js";
import type { Logger } from "../ports/observability.js";

export const EXIT_OK = 0;
/** Configuration, refusal or database failure. */
export const EXIT_FAILED = 1;
/** The command line cannot be run as written. */
export const EXIT_USAGE = 2;

export const REWRAP_USAGE = `Usage: pnpm --filter @aporia/api rewrap-credentials [--help]

Re-seals every stored provider credential under the active vault key. Run it after APORIA_VAULT_ACTIVE_KEY_ID
has changed, and repeat it until a run reports rewrapped 0. Only counts are printed.
  DATABASE_URL       URL of a role with BYPASSRLS or superuser, never the application role (aporia_app)
  APORIA_VAULT_KEYS  or APORIA_VAULT_KEY_FILE, with APORIA_VAULT_ACTIVE_KEY_ID, must hold the real keys.
The command refuses to run without key material, because a throwaway key would make stored credentials unreadable.`;

const NO_KEY_MATERIAL_MESSAGE =
  "rewrap refused: no vault key material is configured (APORIA_VAULT_KEYS or APORIA_VAULT_KEY_FILE). " +
  "Rewrapping without the real keys would seal credentials under a throwaway key and make them unreadable.";

export interface RewrapConnection {
  readonly driver: DbDriver;
  close(): Promise<void>;
}

/** Everything the command touches from outside. Tests pass fakes; the entry point passes the real ones. */
export interface RewrapIo {
  readonly env: EnvSource;
  /** Opens a pool for the URL. The command closes it when done, even after a failed rewrap. */
  readonly connect: (url: string) => RewrapConnection;
  readonly rewrap: (db: AporiaDriverDb, keyring: Keyring) => Promise<RewrapReport>;
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
}

/** Rewraps credentials under the active key. Returns the exit code and never rejects. */
export async function runRewrapCredentials(argv: readonly string[], io: RewrapIo): Promise<number> {
  try {
    return await rewrapCommand(argv, io);
  } catch (error: unknown) {
    io.err(`rewrap failed: ${redact(messageOf(error), io.env["DATABASE_URL"])}`);
    return EXIT_FAILED;
  }
}

async function rewrapCommand(argv: readonly string[], io: RewrapIo): Promise<number> {
  let help: boolean;
  try {
    help = parseHelp(argv);
  } catch (error: unknown) {
    io.err(`${messageOf(error)}\n\n${REWRAP_USAGE}`);
    return EXIT_USAGE;
  }
  if (help) {
    io.out(REWRAP_USAGE);
    return EXIT_OK;
  }
  let config: AppConfig;
  try {
    config = loadConfig(io.env);
  } catch (error: unknown) {
    io.err(`invalid configuration: ${redact(messageOf(error), io.env["DATABASE_URL"])}`);
    return EXIT_FAILED;
  }
  const url = config.DATABASE_URL;
  if (url === undefined) {
    io.err("DATABASE_URL is required: point it at the database as the owner or maintenance role");
    return EXIT_FAILED;
  }
  let keyring: Keyring | undefined;
  try {
    keyring = resolveDbKeyring(config, warningsTo(io.err));
  } catch (error: unknown) {
    io.err(`invalid configuration: ${redact(messageOf(error), url)}`);
    return EXIT_FAILED;
  }
  // Checked before any connection: resolveDbKeyring returns undefined (not an ephemeral key) when nothing is configured.
  if (keyring === undefined) {
    io.err(NO_KEY_MATERIAL_MESSAGE);
    return EXIT_FAILED;
  }
  return rewrapWith(url, keyring, io);
}

async function rewrapWith(url: string, keyring: Keyring, io: RewrapIo): Promise<number> {
  let connection: RewrapConnection | undefined;
  try {
    connection = io.connect(url);
    const report = await io.rewrap(connection.driver.orm, keyring);
    io.out(summaryOf(report));
    return EXIT_OK;
  } catch (error: unknown) {
    io.err(`rewrap failed: ${redact(messageOf(error), url)}`);
    return EXIT_FAILED;
  } finally {
    await connection?.close();
  }
}

function summaryOf(report: RewrapReport): string {
  const line =
    `rewrap complete: ${String(report.accounts)} accounts, ${String(report.scanned)} credential rows scanned, ` +
    `${String(report.rewrapped)} rewrapped`;
  return report.rewrapped > 0 ? `${line}; run again until a run reports rewrapped 0` : line;
}

function parseHelp(argv: readonly string[]): boolean {
  const { values } = parseArgs({
    args: [...argv],
    allowPositionals: false,
    options: { help: { type: "boolean", short: "h", default: false } },
    strict: true,
  });
  return values.help;
}

/** Forwards warnings to stderr. Their fields hold paths and file modes, never key material, so only the message is printed. */
function warningsTo(err: (line: string) => void): Logger {
  const quiet = (): void => undefined;
  return {
    debug: quiet,
    info: quiet,
    error: quiet,
    warn: (_fields, message) => {
      err(`warning: ${message}`);
    },
  };
}

/** Removes the connection string and its password from a message, in case a parser or driver echoes them. */
function redact(message: string, url: string | undefined): string {
  if (url === undefined || url === "") return message;
  let clean = message.split(url).join("<DATABASE_URL>");
  for (const secret of passwordsOf(url)) clean = clean.split(secret).join("<redacted>");
  return clean;
}

function passwordsOf(url: string): string[] {
  try {
    const { password } = new URL(url);
    return [...new Set([password, decodeURIComponent(password)])].filter((value) => value !== "");
  } catch {
    return [];
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
