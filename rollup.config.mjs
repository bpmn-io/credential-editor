import { babel } from '@rollup/plugin-babel';
import { nodeResolve } from '@rollup/plugin-node-resolve';

import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const externals = [
  ...Object.keys(pkg.peerDependencies || {}),
  ...Object.keys(pkg.dependencies || {})
];

const isExternal = id => externals.some(name => id === name || id.startsWith(name + '/'));

export default {
  input: 'src/index.js',
  output: {
    file: pkg.module,
    format: 'esm'
  },
  external: isExternal,
  plugins: [
    nodeResolve(),
    babel({ babelHelpers: 'bundled' })
  ]
};
