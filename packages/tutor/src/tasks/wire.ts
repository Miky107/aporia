import { z } from "zod";

/** One streamed sentence of `say`: the unit the speaker gates, guards and emits. */
export const SAY_SENTENCE = z.string().max(300);

/** What the model is asked to write: `say` as an array, so each sentence closes (and can be spoken) on its own. */
export const SAY_WIRE = z.array(SAY_SENTENCE).min(1).max(8);

const joined = (say: string | readonly string[]): string => (typeof say === "string" ? say : say.join(" "));

/** What the tutor accepts: the array above, or the contract's plain string (replays and scripted providers). Both become one string. */
export const SAY_ACCEPTED = z.union([z.string().max(600), SAY_WIRE]).transform(joined);
