import type { AssembledContext } from "../domain/context.js";
import type { PromptContract } from "../domain/contract.js";
import type { Sha256Hex } from "../domain/ids.js";
import { hashOf } from "../registry/hash.js";

/** Model-independent: the replay key (ADR-034 §6). */
export const computeInputHash = (contract: PromptContract, input: unknown, context: AssembledContext): Sha256Hex =>
  hashOf({
    taskId: contract.taskId,
    promptVersion: contract.promptVersion,
    templateHash: contract.templateHash,
    input,
    blocks: context.blocks.map((b) => b.hash),
  });

export const computeIdempotencyKey = (sessionId: string, turnId: string, taskId: string, inputHash: Sha256Hex): Sha256Hex =>
  hashOf([sessionId, turnId, taskId, inputHash]);
