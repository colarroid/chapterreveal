import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Next 16 ships its lint rules as flat config, so no compatibility layer.
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Only reports that the React Compiler would skip optimising a
      // component; this app doesn't use the compiler, so it protects nothing.
      // The other React Hooks 7 rules are on: where code is intended (a ref
      // kept for callbacks, a choice read from the browser), it says why.
      "react-hooks/preserve-manual-memoization": "off",
    },
  },
  globalIgnores(["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
