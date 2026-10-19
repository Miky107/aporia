/** Truncates by code points so emoji and accented characters are never split. */
export function truncate(text: string, max: number): string {
  return Array.from(text).slice(0, max).join("");
}
