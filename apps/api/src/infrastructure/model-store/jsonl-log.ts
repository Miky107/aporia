import { appendFile, mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";

/** Append-only JSON Lines file. Reads skip a line that does not parse or fails `parse`, so a torn write costs one record. */
export interface JsonlLog<T> {
  /** Every valid record in the file, in write order. The file is read once, on first use. */
  readAll(): Promise<readonly T[]>;
  append(record: T): Promise<void>;
}

async function readText(path: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw error;
  }
}

function parseLine<T>(line: string, parse: (raw: unknown) => T | undefined): T | undefined {
  try {
    return parse(JSON.parse(line));
  } catch {
    return undefined;
  }
}

export function createJsonlLog<T>(
  path: string,
  parse: (raw: unknown) => T | undefined,
): JsonlLog<T> {
  let loaded: Promise<readonly T[]> | undefined;
  const readAll = (): Promise<readonly T[]> => {
    loaded ??= readText(path).then((text) =>
      text
        .split("\n")
        .filter((line) => line.trim() !== "")
        .flatMap((line) => {
          const record = parseLine(line, parse);
          return record === undefined ? [] : [record];
        }),
    );
    return loaded;
  };
  return {
    readAll,
    append: async (record) => {
      await readAll();
      await mkdir(dirname(path), { recursive: true });
      await appendFile(path, `${JSON.stringify(record)}\n`);
    },
  };
}
