import { createWriteStream, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { once } from "node:events";
import type { CheckResult } from "./types";

export interface ResultSink {
  write(result: CheckResult): Promise<void>;
  close(): Promise<void>;
}

/** A sink that drops everything; the default when no output file is requested. */
export const NULL_SINK: ResultSink = {
  write: () => Promise.resolve(),
  close: () => Promise.resolve(),
};

/** Streams one JSON line per case result as it completes, honouring backpressure. */
export function createJsonlSink(path: string): ResultSink {
  mkdirSync(dirname(path), { recursive: true });
  const stream = createWriteStream(path, { encoding: "utf8" });
  return {
    async write(result: CheckResult): Promise<void> {
      if (!stream.write(`${JSON.stringify(result)}\n`)) {
        await once(stream, "drain");
      }
    },
    async close(): Promise<void> {
      stream.end();
      await once(stream, "finish");
    },
  };
}
