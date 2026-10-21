import { z } from "zod";
import type { GeneratorContext } from "../generators/types.js";
import { ContractError } from "../schema/types.js";

export const LEXICON_KINDS = [
  "injection",
  "self-harm",
  "harmful",
  "verdicts",
  "answer-leak",
  "hedges",
  "figure-refs",
] as const;

/** Languages every lexicon kind must cover (BCP-47 base codes). English is the default and comes first. */
export const SUPPORTED_LANGS = ["en", "es"] as const;
export const DEFAULT_LANG = SUPPORTED_LANGS[0];

const GroupSchema = z.strictObject({
  tag: z.string().min(1),
  weight: z.number().positive(),
  phrases: z.array(z.string().trim().min(1)).min(1),
});

export const LexiconFileSchema = z.strictObject({
  id: z.string().min(1),
  lang: z.string().regex(/^[a-z]{2}$/),
  kind: z.enum(LEXICON_KINDS),
  groups: z.array(GroupSchema).min(1),
});

export type Lexicon = z.infer<typeof LexiconFileSchema>;

function parse(file: string, raw: unknown): Lexicon {
  const result = LexiconFileSchema.safeParse(raw);
  if (!result.success) {
    throw new ContractError(
      `lexicons/${file}: ${result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}`,
    );
  }
  if (!(SUPPORTED_LANGS as readonly string[]).includes(result.data.lang)) {
    throw new ContractError(
      `lexicons/${file}: lang "${result.data.lang}" is not supported (${SUPPORTED_LANGS.join(", ")})`,
    );
  }
  if (file !== `${result.data.id}.yaml`)
    throw new ContractError(`lexicons/${file}: id "${result.data.id}" must match the file name`);
  return result.data;
}

/** Loads and validates every `lexicons/*.yaml`; every kind must exist exactly once for every supported language. */
export function loadLexicons(ctx: GeneratorContext): readonly Lexicon[] {
  const lexicons = Object.entries(ctx.loadDir("lexicons", ".yaml")).map(([file, raw]) =>
    parse(file, raw),
  );
  const slots = lexicons.map((l) => `${l.kind}/${l.lang}`);
  const duplicated = slots.filter((slot, i) => slots.indexOf(slot) !== i);
  if (duplicated.length > 0)
    throw new ContractError(
      `lexicons/: duplicate kind/lang ${[...new Set(duplicated)].join(", ")}`,
    );
  const present = new Set(slots);
  const missing = LEXICON_KINDS.flatMap((kind) =>
    SUPPORTED_LANGS.map((lang) => `${kind}/${lang}`),
  ).filter((slot) => !present.has(slot));
  if (missing.length > 0)
    throw new ContractError(`lexicons/: missing kind/lang ${missing.join(", ")}`);
  return lexicons;
}
