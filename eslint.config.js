// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // src/logic is the health logic bundle, kept exactly as delivered (its own style and imports).
    ignores: ['dist/*', 'src/logic/*'],
  },
]);
