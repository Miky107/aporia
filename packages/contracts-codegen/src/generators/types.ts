import { join } from "node:path";
import { loadYaml, loadYamlDir } from "../io/yaml.js";

/** Read access to the contracts folder (or a synthetic fixture with the same layout). */
export interface GeneratorContext {
  readonly contractsDir: string;
  readonly load: (relativePath: string) => unknown;
  readonly loadDir: (relativeDir: string, suffix: string) => Record<string, unknown>;
}

export interface Generator {
  /** Output file name inside the generated folder. */
  readonly file: string;
  /** Returns the file body without the header (the pipeline adds it). */
  readonly generate: (ctx: GeneratorContext) => string | Promise<string>;
}

export function createContext(contractsDir: string): GeneratorContext {
  return {
    contractsDir,
    load: (relativePath) => loadYaml(join(contractsDir, relativePath)),
    loadDir: (relativeDir, suffix) => loadYamlDir(join(contractsDir, relativeDir), suffix),
  };
}
