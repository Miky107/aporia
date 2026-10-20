// Literal-IP classification for SSRF checks (TL-03). No DNS here: resolved addresses are passed in by the caller.
const parseV4 = (s: string): number[] | undefined => {
  const parts = s.split(".");
  if (parts.length !== 4) return undefined;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return nums.every((n) => n >= 0 && n <= 255) ? nums : undefined;
};

const V4_RANGES: readonly (readonly [number, number, number])[] = [
  // [first octet, second-min, second-max] for blocked ranges
  [0, 0, 255], [10, 0, 255], [127, 0, 255], [169, 254, 254], [172, 16, 31], [192, 168, 168], [100, 64, 127],
];

function privateV4(o: readonly number[]): boolean {
  const [a = 0, b = 0] = o;
  if (a >= 224) return true; // multicast, reserved, broadcast
  return V4_RANGES.some(([first, lo, hi]) => a === first && b >= lo && b <= hi);
}

/** One textual group: hex, or a trailing dotted IPv4 that expands to two groups. NaN when malformed. */
function groupValues(g: string): number[] {
  const v4 = g.includes(".") ? parseV4(g) : undefined;
  if (v4) return [(v4[0] ?? 0) * 256 + (v4[1] ?? 0), (v4[2] ?? 0) * 256 + (v4[3] ?? 0)];
  return [/^[0-9a-f]{1,4}$/i.test(g) ? parseInt(g, 16) : NaN];
}

function toGroups(h: string): number[] | undefined {
  if (h === "") return [];
  const groups = h.split(":").flatMap(groupValues);
  return groups.some(Number.isNaN) ? undefined : groups;
}

/** Joins the two halves around `::`, zero-filling to 8 groups. */
function joinHalves(head: number[], tail: number[] | undefined, compressed: boolean): number[] | undefined {
  if (tail === undefined) return undefined;
  if (!compressed) return head.length === 8 ? head : undefined;
  const fill = 8 - head.length - tail.length;
  return fill < 0 ? undefined : [...head, ...new Array<number>(fill).fill(0), ...tail];
}

/** Expands an IPv6 literal into 8 groups, or undefined if malformed. */
function parseV6(raw: string): number[] | undefined {
  const s = raw.replace(/^\[|\]$/g, "").split("%")[0] ?? "";
  const halves = s.split("::");
  if (halves.length > 2) return undefined;
  const head = toGroups(halves[0] ?? "");
  const compressed = halves.length === 2;
  const tail = compressed ? toGroups(halves[1] ?? "") : [];
  return head === undefined ? undefined : joinHalves(head, tail, compressed);
}

const allZero = (g: readonly number[]): boolean => g.every((x) => x === 0);

const isLoopbackOrUnspecified = (g: readonly number[]): boolean => allZero(g) || (allZero(g.slice(0, 7)) && g[7] === 1);

function isMappedPrivateV4(g: readonly number[]): boolean {
  const [, , , , , g5 = 0, g6 = 0, g7 = 0] = g;
  return allZero(g.slice(0, 5)) && g5 === 0xffff && privateV4([g6 >> 8, g6 & 255, g7 >> 8, g7 & 255]);
}

function privateV6(g: readonly number[]): boolean {
  const g0 = g[0] ?? 0;
  const uniqueOrLinkLocal = (g0 & 0xfe00) === 0xfc00 || (g0 & 0xffc0) === 0xfe80;
  return isLoopbackOrUnspecified(g) || uniqueOrLinkLocal || isMappedPrivateV4(g);
}

export type IpVerdict = "public" | "private" | "not_ip";

export function classifyAddress(host: string): IpVerdict {
  const v4 = parseV4(host);
  if (v4) return privateV4(v4) ? "private" : "public";
  if (!host.includes(":")) return "not_ip";
  const v6 = parseV6(host);
  if (!v6) return "private"; // unparseable literal: fail closed
  return privateV6(v6) ? "private" : "public";
}
