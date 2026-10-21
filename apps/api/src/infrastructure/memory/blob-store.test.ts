import { describe } from "vitest";
import { blobStoreContract } from "../../test-support/blob-store-contract.js";
import { createMemoryBlobStore } from "./blob-store.js";

describe("blob store (memory)", () => {
  blobStoreContract(() => createMemoryBlobStore());
});
