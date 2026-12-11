import { runEsBuildBuilder } from '@softarc/native-federation-esbuild';

// Components are render functions in .ts: the esbuild adapter has no .vue loader (spike 1).
const builder = await runEsBuildBuilder('federation.config.mjs', { outputPath: 'dist', adapterConfig: { plugins: [] } });
await builder.close();
