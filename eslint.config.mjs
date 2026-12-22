import prettier from 'eslint-config-prettier';
import imports from 'eslint-plugin-simple-import-sort';
import ts from 'typescript-eslint';
export default [
  { ignores: ['dist/**', 'coverage/**', '.vscode-test/**', 'report/**'] },
  ...ts.configs.recommendedTypeChecked.map((config) => ({
    ...config,
    files: ['**/*.ts'],
  })),
  {
    files: ['**/*.ts'],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',
    },
  },
  {
    files: ['**/*.{ts,mjs,cjs}'],
    plugins: { imports },
    rules: {
      'imports/imports': 'error',
      'imports/exports': 'error',
      complexity: ['error', 10],
      'no-duplicate-imports': 'error',
      'no-unreachable': 'error',
    },
  },
  prettier,
];
