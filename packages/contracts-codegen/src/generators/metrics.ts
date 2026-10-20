import { exportConst, unionType } from "../emit/literal.js";
import { asRecord } from "../schema/types.js";
import type { Generator } from "./types.js";

const TYPES = `export interface MetricDef {
  readonly from: string;
  readonly def?: string;
  readonly target?: string;
  readonly agg?: string;
  readonly by?: string;
  readonly alert?: string;
}
`;

/** Splits a group into metric definitions (mappings) and plain string notes such as \`activation_def\`. */
function partition(group: Readonly<Record<string, unknown>>): { metrics: Record<string, unknown>; notes: Record<string, unknown> } {
  const entries = Object.entries(group);
  return {
    metrics: Object.fromEntries(entries.filter(([, v]) => typeof v === "object")),
    notes: Object.fromEntries(entries.filter(([, v]) => typeof v === "string")),
  };
}

export const metricsGenerator: Generator = {
  file: "metrics.ts",
  generate: (ctx) => {
    const { version, ...groups } = asRecord(ctx.load("metrics.yaml"), "metrics.yaml");
    const parts = Object.fromEntries(Object.entries(groups).map(([name, g]) => [name, partition(asRecord(g, name))]));
    const pick = (key: "metrics" | "notes"): Record<string, unknown> =>
      Object.fromEntries(Object.entries(parts).map(([name, p]) => [name, p[key]]));
    return [
      `export type MetricGroup = ${unionType(Object.keys(groups))};\n`,
      TYPES,
      exportConst("METRICS_VERSION", "number", version),
      "/** Metric definitions by group, then by metric name. */",
      exportConst("METRICS", "Readonly<Record<MetricGroup, Readonly<Record<string, MetricDef>>>>", pick("metrics")),
      "/** Free-text definitions that live next to metrics (e.g. the activation definition). */",
      exportConst("METRIC_NOTES", "Readonly<Record<MetricGroup, Readonly<Record<string, string>>>>", pick("notes")),
    ].join("\n");
  },
};
