// Builds the React Native remotes for iOS and Android into dist/rn/<module>/<platform>/, the static
// site of the Vercel project jaay-mobile-modules (ADR 0012). Each remote installs from its own lockfile.
import { execFileSync } from 'node:child_process';
import { cpSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REMOTES = ['catalog'];
const PLATFORMS = ['ios', 'android'];

/** What the host fetches: the manifest, the container and the chunks; no maps, stats or entry bundle. */
export function published(file) {
  return !file.endsWith('.map') && file !== 'mf-stats.json' && !file.startsWith('index.bundle');
}

function build() {
  const dist = fileURLToPath(new URL('dist/', import.meta.url));
  rmSync(dist, { recursive: true, force: true });
  for (const remote of REMOTES) {
    const cwd = fileURLToPath(new URL(`../${remote}/`, import.meta.url));
    const pnpm = (...args) => execFileSync('corepack', ['pnpm', ...args], { cwd, stdio: 'inherit' });
    pnpm('install', '--ignore-workspace', '--frozen-lockfile');
    for (const platform of PLATFORMS) {
      pnpm(`bundle:${platform}`);
      const out = `${cwd}build/generated/${platform}/`;
      for (const file of readdirSync(out).filter(published)) {
        cpSync(out + file, `${dist}rn/${remote}/${platform}/${file}`, { recursive: true });
      }
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build();
