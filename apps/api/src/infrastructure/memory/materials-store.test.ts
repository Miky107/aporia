import { describe } from "vitest";
import { materialsStoreContract } from "../../test-support/materials-store-contract.js";
import { createMemoryMaterialsStore } from "./materials-store.js";

describe("materials store (memory)", () => {
  materialsStoreContract(() => createMemoryMaterialsStore());
});
