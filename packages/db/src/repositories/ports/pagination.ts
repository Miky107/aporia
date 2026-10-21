// Keyset pagination shared by the paged ports. Cursors are opaque: pass nextCursor back unchanged to read the next page.
export interface PageRequest {
  readonly limit: number;
  readonly cursor?: string | null;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
}
