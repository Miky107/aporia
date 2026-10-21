import { describe } from "vitest";
import { jobStoreContract } from "../../test-support/job-store-contract.js";
import { createMemoryJobStore } from "./job-store.js";

describe("job store (memory)", () => {
  jobStoreContract(() => createMemoryJobStore());
});
