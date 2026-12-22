import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

export default defineConfig([
  globalIgnores(['dist', 'node_modules']),
  js.configs.recommended,
  {
    files: ['src/**/*.{js,jsx}', 'tests/**/*.{js,jsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: {
      // Marcar "cargando" al empezar una petición es el patrón de los hooks de datos del panel
      'react-hooks/set-state-in-effect': 'off',
      // Los teléfonos rechazan caracteres de control a propósito
      'no-control-regex': 'off',
    },
  },
  { files: ['*.config.js', 'scripts/**/*.mjs'], languageOptions: { globals: globals.node } },
]);
