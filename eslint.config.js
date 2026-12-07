// eslint.config.js — TypeScript defaults for the flowie-check code, with Prettier last so the two never fight.
import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import prettier from 'eslint-config-prettier'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'vendor', 'spec']),
  {
    files: ['**/*.ts'],
    extends: [js.configs.recommended, tseslint.configs.recommended, prettier],
    languageOptions: { ecmaVersion: 2022, globals: globals.node },
  },
  // The tests and the release scripts get the same JavaScript checks as the code they test.
  {
    files: ['test/**/*.mjs', 'scripts/**/*.mjs'],
    extends: [js.configs.recommended, prettier],
    languageOptions: { ecmaVersion: 2024, globals: globals.node },
  },
])
