import { runEsBuildBuilder } from '@softarc/native-federation-esbuild';

const builder = await runEsBuildBuilder('federation.config.js', {
  outputPath: 'dist',
  adapterConfig: { plugins: [] },
});
console.log('externals:', builder.externals);
await builder.close();
