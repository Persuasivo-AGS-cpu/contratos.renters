import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Texto legal aprobado: las comillas del documento se quedan tal como las escribió el abogado.
    files: ["src/components/generator/templates/*.tsx", "src/app/terminos/page.tsx", "src/app/privacidad/page.tsx"],
    rules: { "react/no-unescaped-entities": "off" },
  },
  {
    // Se cargan con node --require antes que el servidor: tienen que ser CommonJS.
    files: ["tests/e2e/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
