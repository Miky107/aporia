// Visually confusable code points folded to ASCII (lowercase). Applied after NFKD + lowercase.
const PAIRS: ReadonlyArray<readonly [number, string]> = [
  [0x0430, "a"], [0x0435, "e"], [0x043e, "o"], [0x0440, "p"], [0x0441, "c"], [0x0445, "x"], [0x0443, "y"],
  [0x0456, "i"], [0x0458, "j"], [0x0455, "s"], [0x043a, "k"], [0x043c, "m"], [0x0442, "t"], [0x043d, "h"],
  [0x0501, "d"], [0x0261, "g"], [0x03bf, "o"], [0x03b1, "a"], [0x03b5, "e"], [0x03b9, "i"], [0x03bd, "v"],
  [0x03c1, "p"], [0x03c4, "t"], [0x03c5, "u"], [0x03ba, "k"], [0x0131, "i"],
];

export const HOMOGLYPHS: ReadonlyMap<number, number> = new Map(PAIRS.map(([from, to]) => [from, to.charCodeAt(0)]));

/** Zero-width and soft-hyphen code points: dropped without introducing a separator. */
export function isInvisible(c: number): boolean {
  return (c >= 0x200b && c <= 0x200f) || (c >= 0x2060 && c <= 0x2064) || c === 0xfeff || c === 0x00ad || (c >= 0x202a && c <= 0x202e);
}

/** Combining diacritical marks (left over after NFKD). */
export const isCombining = (c: number): boolean => c >= 0x0300 && c <= 0x036f;
