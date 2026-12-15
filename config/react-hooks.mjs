import reactHooks from 'eslint-plugin-react-hooks';

export const reactHookRules = {
  plugins: { 'react-hooks': reactHooks },
  rules: {
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'error',
  },
};
