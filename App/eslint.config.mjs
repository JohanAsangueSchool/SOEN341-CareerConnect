import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import sonarjs from "eslint-plugin-sonarjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Static analysis (section 5.3): SonarSource's rules (eslint-plugin-sonarjs)
  // for bugs, vulnerabilities, code smells and maintainability. Duplicate code
  // is checked separately by jscpd (.jscpd.json).
  sonarjs.configs.recommended,
  {
    rules: {
      // SA-08, accepted: the remaining nested ternaries are the usual
      // "loading → empty → list" render of a page. They stay visible as
      // warnings in every report instead of failing the build.
      "sonarjs/no-nested-conditional": "warn",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated reports.
    "coverage/**",
    "duplication-report/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
