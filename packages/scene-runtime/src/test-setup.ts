// Tests use the synchronous API, so every renderer is loaded before each test file. Tests that need a cold runtime
// reset modules and import a fresh copy.
import { beforeAll } from "vitest";

import { loadAllRenderers } from "./renderers.js";

beforeAll(async () => {
  await loadAllRenderers();
});
