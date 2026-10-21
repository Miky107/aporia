import type { Props } from "../../props/read.js";
import type { Derived } from "../types.js";
import { countOf } from "./options.js";

/** O(1): the number of particles drawn. */
export function deriveParticleFlow(props: Props): Derived {
  return { count: countOf(props) };
}
