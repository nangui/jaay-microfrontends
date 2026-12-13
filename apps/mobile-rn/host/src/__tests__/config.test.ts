import { config } from '../config';

// Jest has none of the build variables: the local defaults apply.
test('the web app defaults to the local web-shell (pnpm --filter ./apps/web-shell dev, port 3001)', () => {
  expect(config.webUrl).toBe('http://localhost:3001');
});
