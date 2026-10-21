import { silentLogger } from "../adapters/logging/silent-logger.js";
import { systemClock } from "../adapters/system/clock.js";
import { uuidGenerator } from "../adapters/system/ids.js";
import { createPersistence } from "../composition/persistence.js";
import { EXIT_FAILED, runReplay, type ReplayIo } from "./run.js";

/** Entry point of `pnpm replay`. Wiring only: the behaviour lives in `runReplay`. */
const io: ReplayIo = {
  env: process.env,
  open: (config) =>
    createPersistence(config, { clock: systemClock, ids: uuidGenerator, logger: silentLogger }),
  out: (line) => {
    console.log(line);
  },
  err: (line) => {
    console.error(line);
  },
};

runReplay(process.argv.slice(2), io).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error);
    process.exitCode = EXIT_FAILED;
  },
);
