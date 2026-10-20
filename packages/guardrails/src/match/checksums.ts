// Linear-time identifier checksums used by the PII scanner.
const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";

export function luhnValid(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (d < 0 || d > 9) return false;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return digits.length > 0 && sum % 10 === 0;
}

const isDigit = (c: number): boolean => c >= 48 && c <= 57;

/** Spanish DNI (8 digits + letter) or NIE (X/Y/Z + 7 digits + letter), case-insensitive, letter verified. */
export function nationalIdValid(token: string): boolean {
  const t = token.toUpperCase();
  if (t.length !== 9) return false;
  const prefix = "XYZ".indexOf(t.charAt(0));
  const digits = prefix >= 0 ? String(prefix) + t.slice(1, 8) : t.slice(0, 8);
  for (let i = 0; i < digits.length; i++) if (!isDigit(digits.charCodeAt(i))) return false;
  return DNI_LETTERS.charAt(Number(digits) % 23) === t.charAt(8);
}

/** ISO 13616 mod-97 over a compact IBAN (no spaces), rolling remainder, O(n). */
export function ibanValid(compact: string): boolean {
  const s = compact.toUpperCase();
  if (s.length < 15 || s.length > 34) return false;
  const rearranged = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (let i = 0; i < rearranged.length; i++) {
    const c = rearranged.charCodeAt(i);
    if (isDigit(c)) rem = (rem * 10 + (c - 48)) % 97;
    else if (c >= 65 && c <= 90) rem = (rem * 100 + (c - 55)) % 97;
    else return false;
  }
  return rem === 1;
}
