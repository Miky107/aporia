// The provenance words a composer may write in a table row's `_prov`: the contract's English values, and the Spanish
// names SCENES.md uses (persona · medido · supuesto · fuente · calculado). normalize.ts maps them to the contract value,
// so a figure written in the person's language is never refused for the word it chose.

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Lower-cased alias → contract value. Unknown words are left as written, so the validator still names the options. */
export const PROVENANCE_ALIASES: Readonly<Record<string, string>> = {
  persona: "person",
  tú: "person",
  tu: "person",
  "persona-figura": "person-figure",
  medido: "measured",
  medida: "measured",
  medición: "measured",
  supuesto: "assumed",
  asumido: "assumed",
  estimado: "assumed",
  fuente: "source",
  cita: "source",
  cited: "source",
  calculado: "computed",
  derivado: "computed",
  derived: "computed",
};

/** O(1) The contract value for a provenance word, or the word unchanged. */
export const provenanceOf = (word: unknown): unknown =>
  typeof word === "string" ? (PROVENANCE_ALIASES[word.trim().toLowerCase()] ?? word) : word;

/** O(rows) A table primitive whose rows' `_prov` are contract values; anything else comes back as it is. */
export function withProvenance(primitive: unknown): unknown {
  if (!isObject(primitive) || primitive["type"] !== "table" || !Array.isArray(primitive["rows"]))
    return primitive;
  return {
    ...primitive,
    rows: primitive["rows"].map((row: unknown) =>
      isObject(row) && "_prov" in row ? { ...row, _prov: provenanceOf(row["_prov"]) } : row,
    ),
  };
}
