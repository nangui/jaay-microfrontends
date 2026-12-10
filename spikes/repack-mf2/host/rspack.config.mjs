import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as Repack from '@callstack/repack';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// Host: loads the "credit" remote over HTTP (its own dev server on port 9001).
export default Repack.defineRspackConfig((env) => ({
  context: __dirname,
  entry: './index.js',
  output: { uniqueName: 'host' },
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
      name: 'host',
      remotes: { credit: `credit@http://localhost:9001/${env.platform}/mf-manifest.json` },
      // Type sync opens a WebSocket before the RN runtime is ready: off.
      dts: false,
      shared: {
        react: { singleton: true, eager: true, requiredVersion: require('react/package.json').version },
        'react-native': { singleton: true, eager: true, requiredVersion: require('react-native/package.json').version },
      },
    }),
  ],
}));
