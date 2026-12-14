import { loadRemote } from '@module-federation/enhanced/runtime';
import { createServices } from '../App';

// The Module Federation runtime of the build: each call asks it again, so « Réessayer » fetches anew.
jest.mock('@module-federation/enhanced/runtime', () => ({ loadRemote: jest.fn() }));
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), captureMessage: jest.fn(), metrics: { distribution: jest.fn() } }));

const storage = { read: jest.fn(async () => null), write: jest.fn(async () => {}), clear: jest.fn(async () => {}) };

test('the catalog is asked from the federation runtime on each load, with the signed-in client', async () => {
  const services = createServices({ apiUrl: 'https://api.jaay.test', storage, fetch: jest.fn() });
  const screen = { default: () => null };
  jest.mocked(loadRemote).mockRejectedValueOnce(new Error('Failed to get manifest')).mockResolvedValueOnce(screen);

  await expect(services.remotes.load.catalog!()).rejects.toThrow('Failed to get manifest');
  await expect(services.remotes.load.catalog!()).resolves.toBe(screen);
  expect(loadRemote).toHaveBeenCalledTimes(2);
  expect(loadRemote).toHaveBeenLastCalledWith('catalog/CatalogScreen');
  expect(services.remotes.api).toBeDefined();
});
