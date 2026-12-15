import tseslint from 'typescript-eslint';
import { reactHookRules } from '../react-hooks.mjs';

export default tseslint.config({
  ignores: ['dist/**', 'coverage/**', 'node_modules/**'],
}, ...tseslint.configs.recommended, {
  files: ['src/web/**/*.{ts,tsx}', 'src/activity/{app,ui}/**/*.{ts,tsx}'],
  ...reactHookRules,
});
