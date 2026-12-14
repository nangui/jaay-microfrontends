import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as Repack from '@callstack/repack';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const version = (name) => require(`${name}/package.json`).version;

/**
 * The catalog remote (ADR 0004): exposes ./CatalogScreen; react and react-native come from the host.
 * Re.Pack: https://re-pack.dev/docs/features/module-federation
 */
export default Repack.defineRspackConfig(() => ({
  context: __dirname,
  entry: './index.js',
  // Chunks carry their content hash: the host can cache them for good (apps/mobile-rn/vercel).
  output: { uniqueName: 'catalog', chunkFilename: '[name].[contenthash:8].chunk.bundle' },
  resolve: {
    ...Repack.getResolveOptions({ enablePackageExports: true }),
    // The host's tokens, formats and contract types are bundled from ../host/src: their imports
    // resolve from this project's packages, so the host need not be installed to build the remote.
    modules: [path.resolve(__dirname, 'node_modules'), 'node_modules'],
  },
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
      name: 'catalog',
      filename: 'catalog.container.js.bundle',
      exposes: { './CatalogScreen': './src/CatalogScreen' },
      // Type sync opens a WebSocket before React Native is ready (ADR 0004): off.
      dts: false,
      shared: {
        react: { singleton: true, eager: false, requiredVersion: version('react') },
        'react-native': { singleton: true, eager: false, requiredVersion: version('react-native') },
      },
    }),
  ],
}));
