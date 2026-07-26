/**
 * Configuracion de ESLint (flat config) para los dos workspaces.
 *
 * Deliberadamente SIN reglas de estilo: el formato no se discute con un linter,
 * y anadir cien avisos de comillas y comas enseña a ignorar la salida. Aqui solo
 * hay reglas que senalan errores reales o codigo muerto.
 *
 * Tampoco se activa el conjunto con tipos (`recommendedTypeChecked`): el codigo
 * lee `jsonb` y payloads sin forma conocida, asi que inundaria de avisos sobre
 * `any` cada sitio donde eso ya se trata a mano. El typecheck de tsc cubre lo
 * que importa de ahi.
 */
import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "frontend/dist/**",
      "backend/dist/**",
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    // Lo que sale del motor y de la interfaz por igual.
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // El motor usa `catch {}` a proposito en algun sitio; lo que no vale es
      // capturar y no hacer nada con lo capturado.
      "no-empty": ["error", { allowEmptyCatch: true }],
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-console": "off",
    },
  },

  {
    files: ["backend/**/*.ts"],
    languageOptions: {
      globals: { ...globals.node },
    },
  },

  {
    files: ["frontend/src/**/*.{ts,tsx}"],
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { "react-hooks": reactHooks },
    rules: {
      // La unica familia de reglas que aporta algo aqui: un array de
      // dependencias mal puesto es un bug silencioso, no una cuestion de gusto.
      ...reactHooks.configs.recommended.rules,
    },
  },
);
