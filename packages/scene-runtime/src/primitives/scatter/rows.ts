import { asPair, type Pair, type Props } from "../../props/read.js";

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** O(n) The well-formed `[x, y]` pairs of `props.points`. A malformed entry is skipped, so it neither draws nor counts. */
export function pairsOf(props: Props): Pair[] {
  const raw: readonly unknown[] = Array.isArray(props["points"]) ? props["points"] : [];
  return raw.flatMap((entry) => {
    const pair = asPair(entry);
    return pair === undefined ? [] : [pair];
  });
}

/**
 * O(n) Least-squares slope of y on x over the pairs. Undefined when the x values do not spread (fewer than two distinct
 * values), because a vertical cloud has no slope.
 */
export function slopeOf(pairs: readonly Pair[]): number | undefined {
  if (new Set(pairs.map(([x]) => x)).size < 2) return undefined;
  const meanX = mean(pairs.map(([x]) => x));
  const meanY = mean(pairs.map(([, y]) => y));
  let sxy = 0;
  let sxx = 0;
  for (const [x, y] of pairs) {
    sxy += (x - meanX) * (y - meanY);
    sxx += (x - meanX) ** 2;
  }
  return sxy / sxx;
}
