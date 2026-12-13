import * as Sentry from '@sentry/react-native';
import { startMonitoring } from '../monitoring';

jest.mock('@sentry/react-native', () => ({ init: jest.fn() }));

beforeEach(() => jest.mocked(Sentry.init).mockClear());

test('reports errors to Sentry with the DSN given at build time, without tracing or replay', () => {
  expect(startMonitoring('https://key@example.ingest.sentry.io/1')).toBe(true);
  const options = jest.mocked(Sentry.init).mock.calls[0]![0]!;
  expect(options.dsn).toBe('https://key@example.ingest.sentry.io/1');
  expect(options.sendDefaultPii).toBe(false);
  expect(options.tracesSampleRate).toBeUndefined();
  expect(options.integrations).toBeUndefined();
});

test('no DSN (CI, a local build without .env.local): no Sentry, and the app still starts', () => {
  expect(startMonitoring('')).toBe(false);
  expect(Sentry.init).not.toHaveBeenCalled();
});
