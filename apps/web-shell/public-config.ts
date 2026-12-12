/**
 * The API and remote URLs baked into the generated SPA at build time. Locally they default to
 * localhost; a Vercel build must get every one, in https, or it fails instead of shipping a site
 * that calls localhost.
 */
const VARS = {
  apiUrl: ['NUXT_PUBLIC_API_URL', 'http://localhost:3000'],
  remoteModules: ['NUXT_PUBLIC_REMOTE_MODULES', 'http://localhost:4201/remoteEntry.json'],
  remoteAdmin: ['NUXT_PUBLIC_REMOTE_ADMIN', 'http://localhost:4202/remoteEntry.json'],
} as const;

type PublicConfig = { [K in keyof typeof VARS]: string };

export function publicConfig(env: Record<string, string | undefined>): PublicConfig {
  const entries = Object.entries(VARS).map(([key, [name, local]]) => {
    const value = env[name];
    if (env.VERCEL && !value?.startsWith('https://')) throw new Error(`${name} must be set to an https URL for a Vercel build`);
    const url = value || local;
    // The federation runtime fetches this exact address: a bare site address loads a 404.
    if (name.startsWith('NUXT_PUBLIC_REMOTE_') && !url.endsWith('/remoteEntry.json')) {
      throw new Error(`${name} must be the remote's manifest, ending in /remoteEntry.json`);
    }
    return [key, url];
  });
  return Object.fromEntries(entries) as PublicConfig;
}
