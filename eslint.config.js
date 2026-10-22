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
              target: "./packages/scene-runtime",
              from: "./packages",
              except: ["./scene-runtime", "./core"],
              message: "scene-runtime depends only on core",
            },
            {
              target: "./packages/scene-3d",
              from: "./packages",
              except: ["./scene-3d", "./core"],
              message: "scene-3d depends only on core",
            },
            {
              target: "./apps/mcp/src",
              from: "./apps/mcp/widget",
              message: "the server never imports widget code",
            },
            {
              target: "./apps/mcp/widget",
              from: "./apps/mcp/src",
              except: ["./shared"],
              message: "widgets share only src/shared with the server",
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
);
