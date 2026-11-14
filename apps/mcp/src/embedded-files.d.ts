// `import path from "./x.wasm" with { type: "file" }` yields the embedded file's path in a bun executable.
declare module "*.wasm" {
  const path: string;
  export default path;
}
