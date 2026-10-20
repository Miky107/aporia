import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createContext } from "../generators/types.js";

const HERE = dirname(fileURLToPath(import.meta.url));

/** The real contracts/ folder. */
export const REAL_CTX = createContext(join(HERE, "..", "..", "..", "..", "contracts"));

/** Tiny synthetic contracts folder with the same layout. */
export const FIXTURE_CTX = createContext(join(HERE, "..", "__fixtures__", "contracts"));
