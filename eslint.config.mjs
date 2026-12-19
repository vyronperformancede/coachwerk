import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Native iOS-Hülle (eigenes npm-Projekt, siehe mobile/README.md)
    "mobile/**",
    // Fremdcode, unverändert aus npm-Paketen kopiert (z. B. MediaPipe-WebAssembly-Lader)
    "public/vendor/**",
    "public/ocr/**",
  ]),
]);

export default eslintConfig;
