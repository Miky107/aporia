// Canonical concept key (ADR-036 decision 1): a lowercase ASCII slug, stable across accents, case and spacing.
export const CANONICAL_KEY_MAX = 64;

const KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isCanonicalKey(value: string): boolean {
  return value.length <= CANONICAL_KEY_MAX && KEY_PATTERN.test(value);
}

// Maps a human label to its key ("Función cuadrática" -> "funcion-cuadratica"). Null when nothing usable remains.
export function canonicalKeyOf(label: string): string | null {
  const slug = label
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, CANONICAL_KEY_MAX)
    .replace(/-+$/, "");
  return slug.length > 0 ? slug : null;
}
