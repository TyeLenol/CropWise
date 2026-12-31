import hooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {ignores:['dist','public','test-results','playwright-report']},
  {
    files:['src/**/*.{ts,tsx}','e2e/**/*.ts'],
    extends:[tseslint.configs.base],
    plugins:{'react-hooks':hooks},
    rules:{
      'react-hooks/rules-of-hooks':'error',
      'react-hooks/exhaustive-deps':'error',
      '@typescript-eslint/no-unused-vars':'error',
    },
  },
);
