import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as Repack from '@callstack/repack';
import { rspack } from '@rspack/core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);
const version = (name) => require(`${name}/package.json`).version;

/**
 * Rspack configuration enhanced with Re.Pack defaults for React Native.
 *
 * Learn about Rspack configuration: https://rspack.rs/config/
 * Learn about Re.Pack configuration: https://re-pack.dev/docs/guides/configuration
 */

// Build-time configuration (README, « Configuration »): the shell's variables win over the
// repository's git-ignored .env.local, which never overwrites a variable already set.
const envFile = path.resolve(__dirname, '../../../.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);

/** Local defaults: the API of `pnpm --filter ./apps/api dev`, as each simulator reaches the Mac. */
const LOCAL_API = { ios: 'http://localhost:3000', android: 'http://10.0.2.2:3000' };
/** And the web app of `pnpm --filter ./apps/web-shell dev` (port 3001), opened in the browser. */
const LOCAL_WEB = { ios: 'http://localhost:3001', android: 'http://10.0.2.2:3001' };

/** Each remote's own dev server (`pnpm start` in its folder), as each simulator reaches the Mac. */
const LOCAL_REMOTES = { catalog: 9002 };
const LOCAL_MAC = { ios: 'http://localhost', android: 'http://10.0.2.2' };

/**
 * A remote's manifest: under JAAY_MODULES_URL as `/rn/<module>/<platform>/` (apps/mobile-rn/vercel),
 * else on the remote's dev server. Chunks are fetched next to the manifest.
 */
function remote(name, platform) {
  const base = process.env.JAAY_MODULES_URL;
  const url = base
    ? `${base.replace(/\/$/, '')}/rn/${name}/${platform}/mf-manifest.json`
    : `${LOCAL_MAC[platform] ?? LOCAL_MAC.ios}:${LOCAL_REMOTES[name]}/${platform}/mf-manifest.json`;
  return `${name}@${url}`;
}

export default Repack.defineRspackConfig(({ platform }) => ({
  context: __dirname,
  entry: './index.js',
  output: { uniqueName: 'host' },
  resolve: {
    ...Repack.getResolveOptions({ enablePackageExports: true }),
  },
  module: {
    rules: [
      {
        test: /\.[cm]?[jt]sx?$/,
        type: 'javascript/auto',
        use: {
          loader: '@callstack/repack/babel-swc-loader',
          parallel: true,
          options: {},
        },
      },
      ...Repack.getAssetTransformRules(),
    ],
  },
  plugins: [
    new Repack.RepackPlugin(),
    // ADR 0004. Remotes load on demand; react and react-native ship in this bundle, one copy for all.
    new Repack.plugins.ModuleFederationPluginV2({
      name: 'host',
      remotes: { catalog: remote('catalog', platform) },
      // Type sync opens a WebSocket before React Native is ready: off.
      dts: false,
      shared: {
        react: { singleton: true, eager: true, requiredVersion: version('react') },
        'react-native': { singleton: true, eager: true, requiredVersion: version('react-native') },
      },
    }),
    // Sentry tries these optional packages inside try/catch; this app has none of them. Ignored,
    // a require throws MODULE_NOT_FOUND as it does today, without a build warning.
    new rspack.IgnorePlugin({
      resourceRegExp: /^(expo-updates|expo-router|@react-navigation\/native)(\/|$)/,
      contextRegExp: /@sentry[\\/]react-native/,
    }),
    // Only these names reach the bundle, as string literals; nothing else from the environment.
    new rspack.DefinePlugin({
      'process.env.JAAY_API_URL': JSON.stringify(process.env.JAAY_API_URL || LOCAL_API[platform] || LOCAL_API.ios),
      'process.env.JAAY_WEB_URL': JSON.stringify(process.env.JAAY_WEB_URL || LOCAL_WEB[platform] || LOCAL_WEB.ios),
      'process.env.JAAY_MODULES_URL': JSON.stringify(process.env.JAAY_MODULES_URL ?? ''),
      'process.env.SENTRY_DSN_MOBILE_RN': JSON.stringify(process.env.SENTRY_DSN_MOBILE_RN ?? ''),
    }),
  ],
}));
