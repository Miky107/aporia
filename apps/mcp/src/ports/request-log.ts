/** Where the server writes one line per request and the view's diagnostics (`${APORIA_HOME}/logs/server.log`). */
export interface RequestLog {
  write(line: string): void;
}

/** A log that writes nothing (tests that do not look at it). */
export const NO_LOG: RequestLog = { write: () => undefined };
