import { rmSync } from 'node:fs';
import { runEsBuildBuilder } from '@softarc/native-federation-esbuild';
import Vue from 'unplugin-vue/esbuild';

rmSync('dist', { recursive: true, force: true });

// Production mode: no local file paths or devtools data in the public bundle.
const builder = await runEsBuildBuilder('federation.config.mjs', { outputPath: 'dist', adapterConfig: { plugins: [Vue({ isProduction: true })] } });
await builder.close();
