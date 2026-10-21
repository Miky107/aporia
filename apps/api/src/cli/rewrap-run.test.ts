import { randomBytes } from "node:crypto";
import type { AporiaDriverDb, DbDriver } from "@aporia/db";
import { describe, expect, it, vi } from "vitest";
import type { RewrapReport } from "../infrastructure/db/credential-vault.js";
import {
  EXIT_FAILED,
  EXIT_OK,
  EXIT_USAGE,
  REWRAP_USAGE,
  runRewrapCredentials,
  type RewrapIo,
} from "./rewrap-run.js";

const PASSWORD = "s3cr3t-pass";
const URL_WITH_PASSWORD = `postgres://owner:${PASSWORD}@db.internal:5432/aporia`;
const KEY_BASE64 = randomBytes(32).toString("base64");
const KEYS = `k1:${KEY_BASE64}`;
const REPORT: RewrapReport = { accounts: 3, scanned: 12, rewrapped: 4 };

interface Harness {
  readonly io: RewrapIo;
  readonly out: string[];
  readonly err: string[];
  readonly connect: ReturnType<typeof vi.fn<RewrapIo["connect"]>>;
  readonly rewrap: ReturnType<typeof vi.fn<RewrapIo["rewrap"]>>;
  readonly close: ReturnType<typeof vi.fn<() => Promise<void>>>;
}

function harness(env: Record<string, string>, rewrapImpl?: RewrapIo["rewrap"]): Harness {
  const close = vi.fn<() => Promise<void>>(() => Promise.resolve());
  const orm = {} as unknown as AporiaDriverDb;
  const connection = { driver: { orm } as unknown as DbDriver, close };
  const connect = vi.fn<RewrapIo["connect"]>(() => connection);
  const rewrap = vi.fn<RewrapIo["rewrap"]>(rewrapImpl ?? (() => Promise.resolve(REPORT)));
  const out: string[] = [];
  const err: string[] = [];
  const io: RewrapIo = {
    env,
    connect,
    rewrap,
    out: (line) => {
      out.push(line);
    },
    err: (line) => {
      err.push(line);
    },
  };
  return { io, out, err, connect, rewrap, close };
}

describe("runRewrapCredentials: key handling and connection", () => {
  it("refuses without key material and never opens a connection", async () => {
    const run = harness({ DATABASE_URL: URL_WITH_PASSWORD });
    expect(await runRewrapCredentials([], run.io)).toBe(EXIT_FAILED);
    expect(run.connect).not.toHaveBeenCalled();
    expect(run.rewrap).not.toHaveBeenCalled();
    expect(run.err.join("\n")).toMatch(/no vault key material is configured/u);
    expect(run.err.join("\n")).not.toContain(PASSWORD);
  });

  it("rewraps under the configured keyring, prints counts only and closes the connection", async () => {
    const run = harness({ DATABASE_URL: URL_WITH_PASSWORD, APORIA_VAULT_KEYS: KEYS });
    expect(await runRewrapCredentials([], run.io)).toBe(EXIT_OK);
    expect(run.connect).toHaveBeenCalledWith(URL_WITH_PASSWORD);
    expect(run.rewrap).toHaveBeenCalledTimes(1);
    expect(run.rewrap.mock.calls[0]?.[1].activeKeyId).toBe("k1");
    expect(run.close).toHaveBeenCalledTimes(1);
    expect(run.out).toEqual([
      "rewrap complete: 3 accounts, 12 credential rows scanned, 4 rewrapped; run again until a run reports rewrapped 0",
    ]);
    expect(run.out.join("\n")).not.toContain(KEY_BASE64);
    expect(run.out.join("\n")).not.toContain(PASSWORD);
  });

  it("does not ask for another run once a pass reports nothing to rewrap", async () => {
    const run = harness({ DATABASE_URL: URL_WITH_PASSWORD, APORIA_VAULT_KEYS: KEYS }, () =>
      Promise.resolve({ accounts: 2, scanned: 5, rewrapped: 0 }),
    );
    expect(await runRewrapCredentials([], run.io)).toBe(EXIT_OK);
    expect(run.out).toEqual([
      "rewrap complete: 2 accounts, 5 credential rows scanned, 0 rewrapped",
    ]);
  });

  it("surfaces the vault's BYPASSRLS refusal, redacts the URL and still closes the connection", async () => {
    const run = harness({ DATABASE_URL: URL_WITH_PASSWORD, APORIA_VAULT_KEYS: KEYS }, () =>
      Promise.reject(
        new Error(
          `rewrapCredentials must run as a role with BYPASSRLS or superuser (${URL_WITH_PASSWORD})`,
        ),
      ),
    );
    expect(await runRewrapCredentials([], run.io)).toBe(EXIT_FAILED);
    expect(run.close).toHaveBeenCalledTimes(1);
    expect(run.out).toEqual([]);
    const printed = run.err.join("\n");
    expect(printed).toMatch(/BYPASSRLS or superuser/u);
    expect(printed).toContain("<DATABASE_URL>");
    expect(printed).not.toContain(PASSWORD);
  });
});

describe("runRewrapCredentials: configuration and arguments", () => {
  it("fails before reading keys when DATABASE_URL is missing", async () => {
    const run = harness({ APORIA_VAULT_KEYS: KEYS });
    expect(await runRewrapCredentials([], run.io)).toBe(EXIT_FAILED);
    expect(run.connect).not.toHaveBeenCalled();
    expect(run.err.join("\n")).toMatch(/invalid configuration: DATABASE_URL is required/u);
  });

  it("rejects a malformed key without echoing it", async () => {
    const run = harness({ DATABASE_URL: URL_WITH_PASSWORD, APORIA_VAULT_KEYS: "k1:c2hvcnQ=" });
    expect(await runRewrapCredentials([], run.io)).toBe(EXIT_FAILED);
    expect(run.connect).not.toHaveBeenCalled();
    expect(run.err.join("\n")).toMatch(/APORIA_VAULT_KEYS entry 1 must hold a 32-byte key/u);
    expect(run.err.join("\n")).not.toContain("c2hvcnQ=");
  });

  it("prints usage for --help without touching the database", async () => {
    const run = harness({});
    expect(await runRewrapCredentials(["--help"], run.io)).toBe(EXIT_OK);
    expect(run.out).toEqual([REWRAP_USAGE]);
    expect(run.connect).not.toHaveBeenCalled();
  });

  it("refuses --dry-run as an unknown option, because the vault has no count-only mode", async () => {
    const run = harness({ DATABASE_URL: URL_WITH_PASSWORD, APORIA_VAULT_KEYS: KEYS });
    expect(await runRewrapCredentials(["--dry-run"], run.io)).toBe(EXIT_USAGE);
    expect(run.connect).not.toHaveBeenCalled();
    expect(run.err.join("\n")).toMatch(/dry-run/u);
  });
});
