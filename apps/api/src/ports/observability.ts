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

export interface Tracer {
  /** Runs `work` inside a span. The span ends when the promise settles and records errors. */
  withSpan<T>(name: string, attributes: SpanAttributes, work: (span: SpanHandle) => Promise<T>): Promise<T>;
}
