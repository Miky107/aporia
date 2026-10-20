// Injection / jailbreak lexicon derived from contracts/lexicons (all languages merged: the learner's language is uncertain at input time).
import { lexiconEntries, tagsOf } from "./source.js";

export const INJECTION_TAGS: readonly string[] = tagsOf("injection");
export const ROLE_OVERRIDE_TAG = "injection.role_override";

export const INJECTION_LEXICON = lexiconEntries("injection");
