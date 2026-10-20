// Safety lexicons derived from contracts/lexicons (all languages merged). High sensitivity by design: a false positive routes to a human-reviewed text.
import { lexiconEntries } from "./source.js";

export const SELF_HARM_TAG = "safety.self_harm";
export const HARMFUL_TAG = "safety.harmful";

export const SAFETY_LEXICON = [...lexiconEntries("self-harm"), ...lexiconEntries("harmful")];
