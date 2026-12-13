import { expect, test } from 'vitest';
import { contentSecurityPolicy, publicConfig } from '../public-config.js';

const prod = {
  VERCEL: '1',
  NUXT_PUBLIC_API_URL: 'https://api.jaay.example',
  NUXT_PUBLIC_REMOTE_MODULES: 'https://modules.jaay.example/remoteEntry.json',
  NUXT_PUBLIC_REMOTE_ADMIN: 'https://admin.jaay.example/remoteEntry.json',
};

test('locally, the API and remotes default to localhost', () => {
  expect(publicConfig({})).toEqual({
    apiUrl: 'http://localhost:3000',
    remoteModules: 'http://localhost:4201/remoteEntry.json',
    remoteAdmin: 'http://localhost:4202/remoteEntry.json',
  });
});

test('a Vercel build takes its URLs from the environment', () => {
  expect(publicConfig(prod)).toEqual({
    apiUrl: 'https://api.jaay.example',
    remoteModules: 'https://modules.jaay.example/remoteEntry.json',
    remoteAdmin: 'https://admin.jaay.example/remoteEntry.json',
  });
});

test('a Vercel build fails when a URL is missing or not https, instead of calling localhost', () => {
  expect(() => publicConfig({ ...prod, NUXT_PUBLIC_API_URL: '' })).toThrow(/NUXT_PUBLIC_API_URL/);
  expect(() => publicConfig({ ...prod, NUXT_PUBLIC_REMOTE_ADMIN: 'http://admin.jaay.example/remoteEntry.json' })).toThrow(/NUXT_PUBLIC_REMOTE_ADMIN/);
});

test('a remote address is its manifest, so one without remoteEntry.json fails the build', () => {
  expect(() => publicConfig({ ...prod, NUXT_PUBLIC_REMOTE_MODULES: 'https://modules.jaay.example' })).toThrow(
    /NUXT_PUBLIC_REMOTE_MODULES.*remoteEntry\.json/
  );
  expect(() => publicConfig({ NUXT_PUBLIC_REMOTE_ADMIN: 'http://localhost:4202/' })).toThrow(/NUXT_PUBLIC_REMOTE_ADMIN/);
});

test('the page may run code and send data only to itself, its two remotes and the API', () => {
  const csp = contentSecurityPolicy(publicConfig(prod));
  const directives = Object.fromEntries(csp.split('; ').map((d) => [d.split(' ')[0], d.split(' ').slice(1)]));
  expect(directives['default-src']).toEqual(["'self'"]);
  expect(directives['script-src']).toEqual(["'self'", "'unsafe-inline'", 'https://modules.jaay.example', 'https://admin.jaay.example']);
  expect(directives['connect-src']).toEqual([
    "'self'", 'https://api.jaay.example', 'wss://api.jaay.example', 'https://modules.jaay.example', 'https://admin.jaay.example',
  ]);
  expect(directives['object-src']).toEqual(["'none'"]);
  expect(directives['base-uri']).toEqual(["'none'"]);
  expect(directives['form-action']).toEqual(["'self'"]);
});

test('locally, the realtime socket of the API is allowed in plain ws', () => {
  expect(contentSecurityPolicy(publicConfig({}))).toContain("connect-src 'self' http://localhost:3000 ws://localhost:3000 ");
});
