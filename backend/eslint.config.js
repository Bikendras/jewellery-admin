import unusedImports from "eslint-plugin-unused-imports";
import react from "eslint-plugin-react";
import prettier from "eslint-plugin-prettier";

export default [
  {
    ignores: ["node_modules/**"],
  },
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
    },
    settings: {
      react: {
        version: "detect",
      },
    },
    plugins: {
      "unused-imports": unusedImports,
      react,
      prettier,
    },
    rules: {},
  },
];

