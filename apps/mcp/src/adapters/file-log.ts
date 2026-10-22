// The request log on disk: lines appended to one file that rotates at about 1 MB, keeping the previous file as `.1`
// (two files at most). Writing never throws: a log that cannot be written must not break a tool call.
import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { dirname } from "node:path";
import type { RequestLog } from "../ports/request-log.js";

export const MAX_LOG_BYTES = 1_000_000;

const sizeOf = (path: string): number => {
  try {
    return statSync(path).size;
  } catch {
    return 0;
  }
};

/** A log appending to `path`, rotated once it passes `maxBytes`. */
export function createFileLog(path: string, maxBytes: number = MAX_LOG_BYTES): RequestLog {
  let ready = false;
  return {
    write: (line) => {
      try {
        if (!ready) mkdirSync(dirname(path), { recursive: true });
        ready = true;
        if (sizeOf(path) + line.length > maxBytes) renameSync(path, `${path}.1`);
        appendFileSync(path, `${line.replace(/\n/g, " ")}\n`);
      } catch {
        // A full disk or a read-only home: the request goes on without its log line.
      }
    },
  };
}
