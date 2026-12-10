import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as Repack from '@callstack/repack';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// Remote: exposes the Credit screen; react and react-native come from the host.
export default Repack.defineRspackConfig(() => ({
  context: __dirname,
  entry: './index.js',
  output: { uniqueName: 'credit' },
  resolve: { ...Repack.getResolveOptions({ enablePackageExports: true }) },
  module: {
    rules: [
      {
        test: /\.[cm]?[jt]sx?$/,
        type: 'javascript/auto',
        use: { loader: '@callstack/repack/babel-swc-loader', parallel: true, options: {} },
      },
      ...Repack.getAssetTransformRules(),
    ],
  },
  plugins: [
    new Repack.RepackPlugin(),
    new Repack.plugins.ModuleFederationPluginV2({
      name: 'credit',
      filename: 'credit.container.js.bundle',
      exposes: { './CreditScreen': './src/CreditScreen' },
      // Type sync opens a WebSocket before the RN runtime is ready: off.
      dts: false,
      shared: {
        react: { singleton: true, eager: false, requiredVersion: require('react/package.json').version },
        'react-native': { singleton: true, eager: false, requiredVersion: require('react-native/package.json').version },
      },
    }),
  ],
}));
