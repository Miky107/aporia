export type LogFields = Readonly<Record<string, unknown>>;

export interface Logger {
  debug(fields: LogFields, message: string): void;
  info(fields: LogFields, message: string): void;
  warn(fields: LogFields, message: string): void;
  error(fields: LogFields, message: string): void;
}

export type SpanAttributes = Readonly<Record<string, string | number>>;

export interface SpanHandle {
  setAttribute(key: string, value: string | number): void;
}

export interface SpanOptions {
  /**
   * Stable key that anchors the span's trace id (for example `${sessionId}:${turnEventId}`).
   * Spans sharing a key share a trace. Implementations must hash it; the raw key never leaves the process.
   */
  readonly traceKey?: string;
}

export interface Tracer {
  /** Runs `work` inside a span. The span ends when the promise settles and records errors. */
  withSpan<T>(
    name: string,
    attributes: SpanAttributes,
    work: (span: SpanHandle) => Promise<T>,
    options?: SpanOptions,
  ): Promise<T>;
  /** Synchronous variant of `withSpan` for pure or blocking work. */
  withSpanSync<T>(
    name: string,
    attributes: SpanAttributes,
    work: (span: SpanHandle) => T,
    options?: SpanOptions,
  ): T;
}
