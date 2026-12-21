import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";

export default [
  { ignores: ["dist", ".demo", "node_modules"] },
  js.configs.recommended,
  {
    files: ["src/**/*.{js,jsx}"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { react },
    settings: { react: { version: "detect" } },
    rules: { ...react.configs.recommended.rules, ...react.configs["jsx-runtime"].rules, "react/prop-types": "off", "react/no-unescaped-entities": "off" },
  },
  { files: ["src/**/*.{js,jsx}"], ...reactHooks.configs.flat.recommended, rules: { ...reactHooks.configs.flat.recommended.rules, "react-hooks/set-state-in-effect": "off", "react-hooks/purity": "off", "react-hooks/refs": "off" } },
  { files: ["scripts/**/*.mjs", "vite.config.js", "eslint.config.js"], languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.node, ...globals.browser } } },
];
