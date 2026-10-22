/** Supply CommonJS require to ESM bundles without colliding with bundled imports. */
export const CJS_SHIM =
  'import { createRequire as __aporiaCreateRequire } from "node:module"; const require = __aporiaCreateRequire(import.meta.url);';
