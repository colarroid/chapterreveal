import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Next 16 ships its lint rules as flat config, so no compatibility layer.
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // React Hooks lint 7 (with Next 16) adds rules for the React Compiler,
    // which this app doesn't use. What they flag works today; they stay as
    // warnings to clean up gradually (AUDIT.md), not errors that block a build.
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
    },
  },
  globalIgnores(["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
