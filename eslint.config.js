import js from '@eslint/js';
import tseslint from 'typescript-eslint';
export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': 'off', '@typescript-eslint/no-explicit-any': 'off', 'no-empty': 'off', 'prefer-const': 'off', '@typescript-eslint/no-non-null-assertion': 'off' } },
  { ignores: ['dist', 'node_modules', 'tests/smoke.mjs', 'tests/smoke3d.mjs', 'tests/mobile.mjs', 'tests/previews.mjs'] },
);
