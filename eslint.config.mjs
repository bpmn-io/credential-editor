import bpmnIoPlugin from 'eslint-plugin-bpmn-io';
import reactHooksPlugin from 'eslint-plugin-react-hooks';

const files = {
  ignored: [
    'coverage',
    'dist',
    'tmp'
  ],
  build: [
    'eslint.config.mjs',
    'karma.config.cjs',
    'rollup.config.mjs'
  ],
  test: [
    'test/**/*.js'
  ]
};

export default [
  {
    ignores: files.ignored
  },

  // build
  ...bpmnIoPlugin.configs.node.map(config => {
    return {
      ...config,
      files: files.build
    };
  }),

  // lib + test
  ...bpmnIoPlugin.configs.browser.map(config => {
    return {
      ...config,
      ignores: files.build
    };
  }),
  ...bpmnIoPlugin.configs.jsx.map(config => {
    return {
      ...config,
      ignores: files.build
    };
  }),

  // test
  ...bpmnIoPlugin.configs.mocha.map(config => {
    return {
      ...config,
      files: files.test,
      ignores: files.build
    };
  }),

  {
    languageOptions: {
      globals: {
        require: true
      }
    },
    files: [ 'test/**/*.js' ]
  },

  {
    settings: {
      react: {
        version: 'detect'
      }
    }
  },

  {
    plugins: {
      'react-hooks': reactHooksPlugin
    },
    rules: {
      ...reactHooksPlugin.configs.recommended.rules,
      'react-hooks/exhaustive-deps': 'off'
    },
    ignores: files.build
  }
];
