export const GENERATED_README = `# packages/core/generated

This folder is **generated** from \`contracts/\` by \`@aporia/contracts-codegen\`. Do not edit it by hand and do not commit it (it is gitignored).

- Regenerate: \`pnpm contracts:build\`
- Detect drift / validate contract examples: \`pnpm contracts:check\`

Every \`.ts\` file starts with a "GENERATED — do not edit" banner and a \`content-sha256\` of its body.
Import from \`./generated/index.js\` (or a specific module). Zod v4 (\`zod\`) must be a dependency of the consuming package.
`;
