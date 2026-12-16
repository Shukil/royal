// בדיקת קוד לשרת (npm run lint). האתר בודק את עצמו ב-cruise-frontend/eslint.config.js
const js = require('@eslint/js');
const globals = require('globals');
const { defineConfig, globalIgnores } = require('eslint/config');

module.exports = defineConfig([
  globalIgnores(['cruise-frontend/', 'node_modules/', 'coverage/']),
  {
    files: ['**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: globals.node,
    },
    rules: {
      // משתנה שלא בשימוש הוא כמעט תמיד שארית. מותר רק כשהשם מתחיל ב-_ (למשל next ב-middleware של שגיאות)
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
    },
  },
]);
