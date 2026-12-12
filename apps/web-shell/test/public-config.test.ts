import { expect, test } from 'vitest';
import { publicConfig } from '../public-config.js';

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
