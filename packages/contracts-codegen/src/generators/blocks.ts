import { exportConst, unionType } from "../emit/literal.js";
import { BLOCK_FRESHNESS, BLOCK_OVERFLOWS, BLOCK_SOURCES, loadBlocks } from "../blocks/load.js";
import type { Generator } from "./types.js";

const TYPES = `export interface ContextBlockDecl {
  readonly id: string;
  readonly source: BlockSource;
  /** Budget of this block on its own, in tokens. */
  readonly maxTokens: number;
  /** 0 is never trimmed; a higher number is dropped first. */
  readonly priority: number;
  readonly overflow: BlockOverflow;
  readonly freshness: BlockFreshness;
  /** Prompts that receive the block. */
  readonly tasks: readonly TaskId[];
}
`;

export const blocksGenerator: Generator = {
  file: "blocks.ts",
  generate: (ctx) => {
    const { blocks, charsPerToken, keepLastTurns } = loadBlocks(ctx);
    return [
      `import type { TaskId } from "./prompts.js";\n`,
      `export type BlockSource = ${unionType(BLOCK_SOURCES)};`,
      `export type BlockOverflow = ${unionType(BLOCK_OVERFLOWS)};`,
      `export type BlockFreshness = ${unionType(BLOCK_FRESHNESS)};\n`,
      TYPES,
      exportConst("BLOCKS_CHARS_PER_TOKEN", "number", charsPerToken),
      exportConst("BLOCKS_KEEP_LAST_TURNS", "number", keepLastTurns),
      "/** Context block declarations (contracts/prompts/blocks.yaml), in assembly order. */",
      exportConst("BLOCKS", "readonly ContextBlockDecl[]", blocks),
    ].join("\n");
  },
};
