import eslint from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import vue from 'eslint-plugin-vue';
import tseslint from 'typescript-eslint';

export default tseslint.config(
    {
        ignores: ['dist', 'node_modules', '.vscode'],
    },
    eslint.configs.recommended,
    ...tseslint.configs.recommended,
    ...vue.configs['flat/essential'],
    {
        plugins: {
            '@stylistic': stylistic,
        },
        rules: {
            '@stylistic/indent': ['error', 4, { SwitchCase: 1 }],
            '@stylistic/semi': 'error',
            '@stylistic/quotes': ['error', 'single', { avoidEscape: true }],
            '@stylistic/no-trailing-spaces': 'error',
            '@stylistic/eol-last': ['error', 'always'],
            'max-lines': ['error', {
                max: 500,
                skipBlankLines: false,
                skipComments: false,
            }],
        },
    },
    {
        files: ['**/*.{ts,vue}'],
        rules: {
            'no-undef': 'off',
        },
    },
    {
        files: ['scripts/**/*.mjs', 'tests/**/*.mjs', 'vite.config.ts'],
        languageOptions: {
            globals: {
                Buffer: 'readonly',
                URL: 'readonly',
                console: 'readonly',
                fetch: 'readonly',
                setTimeout: 'readonly',
            },
        },
    },
    {
        files: ['**/*.vue'],
        languageOptions: {
            parserOptions: {
                parser: tseslint.parser,
            },
        },
        rules: {
            'vue/html-indent': ['error', 4],
            'max-lines': ['error', {
                max: 220,
                skipBlankLines: true,
                skipComments: true,
            }],
        },
    },
);
