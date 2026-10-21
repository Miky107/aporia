import { createPostgresDriver } from "@aporia/db";
import { rewrapCredentials } from "../infrastructure/db/credential-vault.js";
import { EXIT_FAILED, runRewrapCredentials, type RewrapIo } from "./rewrap-run.js";

/** Entry point of `pnpm rewrap-credentials`. Wiring only: the behaviour lives in `runRewrapCredentials`. */
const io: RewrapIo = {
  env: process.env,
  connect: (url) => {
    const driver = createPostgresDriver({ url, maxConnections: 1 });
    return { driver, close: () => driver.close() };
  },
  rewrap: rewrapCredentials,
  out: (line) => {
    console.log(line);
  },
  err: (line) => {
    console.error(line);
  },
};

runRewrapCredentials(process.argv.slice(2), io).then(
  (code) => {
    process.exitCode = code;
  },
  () => {
    console.error("rewrap failed unexpectedly");
    process.exitCode = EXIT_FAILED;
  },
);
