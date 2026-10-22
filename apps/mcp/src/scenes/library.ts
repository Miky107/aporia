// Library scenes: small, verified figures in library/*.json at the package root. Each is {title, representation, spec};
// the file name (without .json) is the id that aporia_show accepts as scene=<id>.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface LibraryScene {
  readonly id: string;
  readonly title: string;
  readonly representation: string;
  readonly spec: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parseScene = (id: string, text: string): LibraryScene => {
  const value: unknown = JSON.parse(text);
  if (
    !isRecord(value) ||
    typeof value["title"] !== "string" ||
    typeof value["representation"] !== "string" ||
    !("spec" in value)
  ) {
    throw new Error(`library/${id}.json needs title, representation and spec`);
  }
  return {
    id,
    title: value["title"],
    representation: value["representation"],
    spec: value["spec"],
  };
};

/** Reads every library scene under `root/library`. A malformed file throws, so a broken library never ships. */
export function loadLibrary(root: string): ReadonlyMap<string, LibraryScene> {
  const dir = join(root, "library");
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort();
  return new Map(
    files.map((file): [string, LibraryScene] => {
      const id = file.slice(0, -".json".length);
      return [id, parseScene(id, readFileSync(join(dir, file), "utf8"))];
    }),
  );
}
