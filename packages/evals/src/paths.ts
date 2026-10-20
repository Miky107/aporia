import { fileURLToPath } from "node:url";

/** Root of this package (packages/evals). */
export const PACKAGE_DIR = fileURLToPath(new URL("..", import.meta.url));

/** The repository's contracts/ folder, the source of truth for schemas, prompts and evals. */
export const CONTRACTS_DIR = fileURLToPath(new URL("../../../contracts", import.meta.url));

/** Canned task outputs for the fixture executor. */
export const FIXTURES_DIR = fileURLToPath(new URL("../fixtures", import.meta.url));

/** Recorded executions for the replay executor (`<task>/<slug>.json`). */
export const CASSETTES_DIR = fileURLToPath(new URL("../cassettes", import.meta.url));
