import { rmSync } from 'node:fs';
import { runEsBuildBuilder } from '@softarc/native-federation-esbuild';

rmSync('dist', { recursive: true, force: true });

// Components are render functions in .ts: the esbuild adapter has no .vue loader (spike 1).
const builder = await runEsBuildBuilder('federation.config.mjs', { outputPath: 'dist', adapterConfig: { plugins: [] } });
await builder.close();
