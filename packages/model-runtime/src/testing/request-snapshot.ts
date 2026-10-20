import { canonicalize } from "../registry/hash.js";
import type { ModelRequest } from "../domain/request.js";

/** Stable, human-diffable rendering of a canonical request (keys sorted) for `toMatchSnapshot`. */
export const snapshotRequest = (req: ModelRequest): string => JSON.stringify(JSON.parse(canonicalize(req)), null, 2);
