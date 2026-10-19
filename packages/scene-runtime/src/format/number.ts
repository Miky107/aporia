const formatters = new Map<number, Intl.NumberFormat>();

function formatterFor(precision: number): Intl.NumberFormat {
  const cached = formatters.get(precision);
  if (cached) return cached;
  const created = new Intl.NumberFormat("es", { maximumFractionDigits: precision });
  formatters.set(precision, created);
  return created;
}

/** Locale-formatted number (Spanish decimal comma); non-finite values read as words, not "NaN". */
export function formatNumber(value: number, precision = 3): string {
  if (Number.isNaN(value)) return "indefinido";
  if (!Number.isFinite(value)) return value > 0 ? "infinito" : "menos infinito";
  const text = formatterFor(Math.min(Math.max(Math.trunc(precision), 0), 10)).format(value);
  return text === "-0" ? "0" : text;
}
