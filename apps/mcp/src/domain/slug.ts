// Stable, filesystem-safe names: project slugs and concept keys.

const MAX_SLUG = 48;

/** Lowercase ASCII words joined by hyphens; accents are folded, everything else dropped. */
export function slugify(text: string): string {
  const folded = text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const slug = folded.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug.slice(0, MAX_SLUG).replace(/-+$/g, "") || "project";
}

/** The slug of `text`, suffixed `-2`, `-3`… until it is not in `taken`. */
export function uniqueSlug(text: string, taken: ReadonlySet<string>): string {
  const base = slugify(text);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${String(n)}`)) n += 1;
  return `${base}-${String(n)}`;
}

/** The key two projects share for the same concept: folded, lowercase, single spaces. */
export const conceptKey = (text: string): string => slugify(text).replace(/-/g, " ");

/** A project slug the store accepts: guards paths built from user input. */
export const isSlug = (value: string): boolean =>
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 64;
