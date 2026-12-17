import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

// Kept out of the selectors so this file doesn't trip its own rule.
const oldToken = "indigo";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Formatting is Prettier's job; this turns off the lint rules that would fight it.
  prettier,
  {
    // D67 renamed the indigo token to denim. An old class name would draw nothing (tokens.css
    // clears Tailwind's own colours), so it fails here instead.
    rules: {
      "no-restricted-syntax": [
        "error",
        ...[
          `Literal[value=/-${oldToken}\\b/]`,
          `TemplateElement[value.raw=/-${oldToken}\\b/]`,
        ].map((selector) => ({
          selector,
          message: "The indigo token is now denim (D67): use the denim class.",
        })),
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Written by Playwright when it runs.
    "test-results/**",
    "playwright-report/**",
  ]),
]);

export default eslintConfig;
