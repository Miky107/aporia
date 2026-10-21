// Root ESLint config. Architecture boundaries: packages may not import apps; core imports nothing from the workspace.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import importX from "eslint-plugin-import-x";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/generated/**",
      "**/coverage/**",
      "**/.tmp/**",
      "**/node_modules/**",
      "**/*.config.*",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    plugins: { "import-x": importX },
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      complexity: ["error", 10],
      "max-depth": ["error", 3],
      "max-params": ["error", 4],
      "max-lines-per-function": ["error", { max: 60, skipBlankLines: true, skipComments: true }],
      "no-param-reassign": "error",
      "prefer-const": "error",
      "@typescript-eslint/explicit-module-boundary-types": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "import-x/no-cycle": "error",
      "import-x/no-restricted-paths": [
        "error",
        {
          zones: [
            { target: "./packages", from: "./apps", message: "packages must not depend on apps" },
            {
              target: "./packages/core",
              from: "./packages",
              except: ["./core"],
              message: "core depends on nothing in the workspace",
            },
            {
              target: "./packages/guardrails",
              from: "./packages",
              except: ["./guardrails", "./core"],
              message: "guardrails depends only on core",
            },
            {
              target: "./packages/evals",
              from: "./packages",
              except: [
                "./evals",
                "./core",
                "./contracts-codegen",
                "./guardrails",
                "./model-runtime",
                "./tutor",
              ],
              message:
                "evals consumes core, contracts-codegen, guardrails, model-runtime and tutor only",
            },
            {
              target: "./packages/graph",
              from: "./packages",
              except: ["./graph", "./core"],
              message: "graph depends only on core",
            },
            {
              target: "./packages/model-runtime",
              from: "./packages",
              except: ["./model-runtime", "./core"],
              message: "model-runtime depends only on core (generated contracts)",
            },
            {
              target: "./apps/api",
              from: "./packages",
              except: ["./core", "./tutor", "./model-runtime", "./guardrails", "./db", "./graph"],
              message:
                "apps/api composes tutor, model-runtime, guardrails, db, graph and core only (ADR-034 §1)",
            },
          ],
        },
      ],
    },
  },
  // Plain Node scripts sit outside every tsconfig: lint them without type information. Node defines their globals; types, where any, live in a .d.mts.
  {
    files: ["tools/**/*.{mjs,mts}", "apps/*/scripts/**/*.mjs"],
    ...tseslint.configs.disableTypeChecked,
    rules: {
      ...tseslint.configs.disableTypeChecked.rules,
      "no-undef": "off",
      "@typescript-eslint/explicit-module-boundary-types": "off",
    },
  },
  // ADR-034: vendor AI SDKs and the `ai` helpers are importable only inside the adapter layer.
  {
    files: ["packages/model-runtime/src/**/*.ts"],
    ignores: ["packages/model-runtime/src/adapters/aisdk/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["ai", "ai/*", "@ai-sdk/*"],
              message: "AI SDK imports are allowed only in src/adapters/aisdk (ADR-034)",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["packages/model-runtime/src/adapters/aisdk/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["ai", "ai/*"],
              message:
                "Use LanguageModelV4.doStream directly; the `ai` helpers are forbidden (ADR-034)",
            },
          ],
        },
      ],
    },
  },
  // ADR-034: the api never imports a vendor AI SDK; providers arrive through model-runtime's adapters.
  {
    files: ["apps/api/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["ai", "ai/*", "@ai-sdk/*"],
              message: "Vendor AI SDK imports belong to model-runtime's aisdk adapters (ADR-034)",
            },
          ],
        },
      ],
    },
  },
);
