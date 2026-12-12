import { runEsBuildBuilder } from '@softarc/native-federation-esbuild';

const builder = await runEsBuildBuilder('federation.config.mjs', {
  outputPath: 'public/federation',
  entryPoints: ['federation/uses-vue.js'],
  tsConfig: 'federation/tsconfig.json',
  adapterConfig: { plugins: [] },
});
await builder.close();
