/**
 * Reading the final result out of a person's attempt, in any language. Pure and generic: it knows numbers, lists and
 * where an attempt usually states its result, never a domain. It reads facts out of text; deciding what they mean is
 * left to the caller. Everything is accent-folded and lowercased first, so markers and units match in es and en.
 */

/** One number as written: its value and how many decimals the person wrote (a rounded result is judged by those). */
export interface Reading {
  readonly value: number;
  readonly decimals: number;
}

/** A written number can have more than one reading ("1,234" is 1234 or 1.234); every reading is kept. */
export type Candidate = readonly Reading[];

const SPACES = /[\u00a0\u202f]/gu;
const TOKEN =
  /(?<![\p{L}_])(\d+\s*\/\s*\d+|\d[\d.,\u00a0\u202f]*\d(?:e[-+]?\d+)?|\d(?:e[-+]?\d+)?)/gu;
/** "1 234,5": a number grouped by plain spaces, offered as one more reading next to the separate numbers. */
const SPACE_GROUPED = /(?<![\p{L}\d_.,])\d{1,3}(?: \d{3})+(?:[.,]\d+)?(?![\d.,])/gu;
const MARKER =
  /(?:^|[^\p{L}])(?:resultados?|results?|respuesta|answer|solucion|solution|total|por lo tanto|therefore|entonces)(?![\p{L}])|=>|⇒|→|∴/gu;
const BRACKETED = /[([{<]([^()[\]{}<>]*)[)\]}>]/gu;

/** Lowercase, accents folded, the true minus sign read as a hyphen. */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\u2212\u2012]/gu, "-");
}

const decimalsOf = (text: string): number => text.split(".")[1]?.length ?? 0;

function plain(value: number, decimals: number): Candidate {
  return Number.isFinite(value) ? [{ value, decimals }] : [];
}

function fractionOf(text: string): Candidate {
  const [top, bottom] = text.split("/").map((part) => Number(part.trim()));
  return top === undefined || bottom === undefined || bottom === 0
    ? []
    : plain(top / bottom, Number.POSITIVE_INFINITY);
}

function bothSeparators(text: string): Candidate {
  const decimal = text.lastIndexOf(".") > text.lastIndexOf(",") ? "." : ",";
  const group = decimal === "." ? "," : ".";
  const normal = text.split(group).join("").replace(decimal, ".");
  return plain(Number(normal), decimalsOf(normal));
}

/** "1,234" is a thousand grouping or a decimal; the reader does not know which, so both are offered. */
function oneSeparator(text: string, separator: string): Candidate {
  const parts = text.split(separator);
  const grouped =
    parts.slice(1).every((part) => part.length === 3) &&
    (parts[0]?.length ?? 0) <= 3 &&
    parts[0] !== "0";
  const together = Number(parts.join(""));
  if (parts.length > 2) return grouped ? plain(together, 0) : [];
  const decimal = parts.join(".");
  return grouped
    ? [...plain(Number(decimal), decimalsOf(decimal)), ...plain(together, 0)]
    : plain(Number(decimal), decimalsOf(decimal));
}

/** Every reading of one numeric token of the attempt. */
export function readingsOf(token: string): Candidate {
  const text = token.replace(SPACES, "");
  if (text.includes("/")) return fractionOf(text);
  const dots = text.includes(".");
  const commas = text.includes(",");
  if (dots && commas) return bothSeparators(text);
  if (dots || commas) return oneSeparator(text, dots ? "." : ",");
  return plain(Number(text), 0);
}

/** The sign sits right before the token, and only counts as a sign when it does not follow a digit or a letter. */
function signedAt(text: string, index: number): 1 | -1 {
  return text[index - 1] === "-" && !/[\p{L}\d)\]]/u.test(text[index - 2] ?? " ") ? -1 : 1;
}

/** "1,2,3" is a list, not a grouped number: a token with several commas that are not thousand groups splits. */
function partsOf(token: string, listy: boolean): string[] {
  if (listy && token.includes(",")) return token.split(",").filter((part) => part.length > 0);
  const parts = token.split(",");
  const grouped = parts.slice(1).every((part) => part.length === 3);
  return parts.length > 2 && !grouped && !token.includes(".") ? parts : [token];
}

/**
 * The numbers of a text, in order, each with its readings. `listy` reads every comma as a separator between numbers
 * ("20,22" is then two numbers, not 20.22): the reading of a list, tried next to the plain one.
 */
export function candidatesIn(text: string, listy = false): Candidate[] {
  const out: Candidate[] = [];
  for (const match of text.matchAll(TOKEN)) {
    const sign = signedAt(text, match.index);
    for (const part of partsOf(match[1] ?? "", listy)) {
      const readings = readingsOf(part).map((reading) => ({
        ...reading,
        value: sign * reading.value,
      }));
      if (readings.length > 0) out.push(readings);
    }
  }
  for (const match of text.matchAll(SPACE_GROUPED)) {
    const readings = readingsOf(match[0].replace(/ /gu, ""));
    if (readings.length > 0) out.push(readings);
  }
  return out;
}

/** The text after the last place where an attempt announces its result; null when it announces none. */
export function afterMarker(text: string): string | null {
  let end = -1;
  for (const match of text.matchAll(MARKER)) end = match.index + match[0].length;
  return end < 0 ? null : text.slice(end);
}

/** Sentences and lines of the attempt; a period inside a number does not split. */
export function chunksOf(text: string): string[] {
  return text
    .split(/\n+|(?<=[.!?])\s+(?=[\p{L}\d])/u)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);
}

/** The result of an equality chain: the first number after its last "=" ("2*3+1 = 7 = 7" gives 7). */
export function chainResult(chunk: string): Candidate | null {
  const at = Math.max(chunk.lastIndexOf("="), chunk.lastIndexOf("≈"));
  if (at < 0) return null;
  return candidatesIn(chunk.slice(at + 1))[0] ?? null;
}

/** The result of every equality chain, in the order written. */
export function chainResults(text: string): Candidate[] {
  return chunksOf(text).flatMap((chunk) => {
    const result = chainResult(chunk);
    return result === null ? [] : [result];
  });
}

/** The numbers of each bracketed group that holds at least two, by every way the separators can be read. */
export function groupsIn(text: string): Candidate[][] {
  const groups: Candidate[][] = [];
  for (const match of text.matchAll(BRACKETED)) {
    const content = match[1] ?? "";
    const readings = [
      splitOn(content, /\s*;\s*/u),
      splitOn(content, /\s*,\s*/u),
      splitOn(content, /\s+/u),
    ];
    for (const reading of readings) if (reading.length >= 2) groups.push(reading);
  }
  return groups;
}

/** One candidate per piece that holds a number; a piece such as "s = 20" reads as its last number. */
function splitOn(content: string, separator: RegExp): Candidate[] {
  return content.split(separator).flatMap((piece) => {
    const found = candidatesIn(piece).at(-1);
    return found === undefined ? [] : [found];
  });
}
