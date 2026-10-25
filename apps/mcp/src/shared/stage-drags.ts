const record = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
export function stageParameterRanges(
  spec: unknown,
): Readonly<Record<string, { min: number; max: number; step: number }>> {
  const params = record(record(record(spec)["model"])["params"]);
  return Object.fromEntries(
    Object.entries(params).flatMap(([name, raw]) => {
      const p = record(raw),
        r = p["range"];
      if (!Array.isArray(r) || r.length !== 2 || p["owner"] === "agent") return [];
      return [
        [
          name,
          {
            min: Math.min(Number(r[0]), Number(r[1])),
            max: Math.max(Number(r[0]), Number(r[1])),
            step: Number(p["step"] ?? 0),
          },
        ],
      ];
    }),
  );
}
