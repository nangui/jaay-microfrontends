import * as Sentry from '@sentry/react-native';
import { sentryMonitor, startMonitoring } from '../monitoring';

jest.mock('@sentry/react-native', () => ({ init: jest.fn(), captureMessage: jest.fn(), metrics: { distribution: jest.fn() } }));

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

test('activation_to_screen goes to Sentry as a distribution in milliseconds, tagged with the stack', () => {
  sentryMonitor.activationToScreen(1200);
  expect(Sentry.metrics.distribution).toHaveBeenCalledWith('activation_to_screen', 1200, { unit: 'millisecond', attributes: { stack: 'react-native' } });
});

test('a realtime message of an unknown version is reported as a warning', () => {
  sentryMonitor.ignoredMessage(2);
  expect(Sentry.captureMessage).toHaveBeenCalledWith('Realtime message of unknown version ignored: v=2', 'warning');
});
