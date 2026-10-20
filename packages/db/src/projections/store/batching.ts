// Rows per INSERT statement. The widest graph table has 13 columns, so one statement stays far below
// PostgreSQL's 65535 bind-parameter limit.
export const INSERT_BATCH = 500;

// Consecutive slices of at most `size` rows, in input order. Every row lands in exactly one slice.
export function chunked<T>(rows: readonly T[], size = INSERT_BATCH): T[][] {
  const batches: T[][] = [];
  for (let start = 0; start < rows.length; start += size) {
    batches.push(rows.slice(start, start + size));
  }
  return batches;
}
