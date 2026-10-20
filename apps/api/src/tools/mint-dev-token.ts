import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { DEV_JWT_SECRET } from "../config.js";
import { mintToken, TEST_AUDIENCE, TEST_ISSUER, TEST_USER_ID } from "../test-support/tokens.js";

export const USAGE = `Usage: mint-dev-token [--sub <id>] [--tenant <id>] [--ttl <jose-duration>]

Prints an HS256 bearer token for local development to stdout.
  --sub     subject / learner id (default: ${TEST_USER_ID})
  --tenant  tenant claim (omitted when not set)
  --ttl     lifetime, e.g. 8h, 30m, 3600s (default: 8h)

Signs with APORIA_JWT_SECRET when set, otherwise the development secret.
Audience and issuer follow APORIA_JWT_AUDIENCE and APORIA_JWT_ISSUER when set.
Refuses to run when NODE_ENV=production.`;

const DEFAULT_TTL = "8h";

export interface MintOptions {
  readonly subject: string;
  readonly tenant: string | undefined;
  readonly ttl: string;
}

export type Environment = Readonly<Record<string, string | undefined>>;

function nonBlank(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === "" ? undefined : trimmed;
}

/** Parses CLI flags. Returns "help" for --help; throws on unknown flags. */
export function parseMintArgs(argv: readonly string[]): MintOptions | "help" {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      sub: { type: "string" },
      tenant: { type: "string" },
      ttl: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    strict: true,
  });
  if (values.help) return "help";
  return {
    subject: values.sub ?? TEST_USER_ID,
    tenant: values.tenant,
    ttl: values.ttl ?? DEFAULT_TTL,
  };
}

/** Signs a token with the secret, audience and issuer the api will verify against. */
export function mintDevToken(options: MintOptions, env: Environment): Promise<string> {
  return mintToken({
    sub: options.subject,
    ...(options.tenant === undefined ? {} : { tenant: options.tenant }),
    expiresIn: options.ttl,
    secret: nonBlank(env.APORIA_JWT_SECRET) ?? DEV_JWT_SECRET,
    aud: nonBlank(env.APORIA_JWT_AUDIENCE) ?? TEST_AUDIENCE,
    iss: nonBlank(env.APORIA_JWT_ISSUER) ?? TEST_ISSUER,
  });
}

/** The CLI body: parses argv, refuses production, writes the token (or usage) through `write`. */
export async function runMintDevToken(
  argv: readonly string[],
  env: Environment,
  write: (text: string) => void,
): Promise<void> {
  const parsed = parseMintArgs(argv);
  if (parsed === "help") {
    write(`${USAGE}\n`);
    return;
  }
  if (env.NODE_ENV === "production") {
    throw new Error("refuses to run when NODE_ENV=production");
  }
  write(`${await mintDevToken(parsed, env)}\n`);
}

function isEntrypoint(): boolean {
  return process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isEntrypoint()) {
  runMintDevToken(process.argv.slice(2), process.env, (text) => {
    process.stdout.write(text);
  }).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`mint-dev-token: ${message}\n`);
    process.exitCode = 1;
  });
}
