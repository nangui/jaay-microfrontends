// Error reporting with Sentry's React Native SDK: errors only for now, no tracing and no replay.
// The DSN comes at build time (src/config.ts); without one, nothing is sent.
import * as Sentry from '@sentry/react-native';

export function startMonitoring(dsn: string): boolean {
  if (!dsn) return false;
  Sentry.init({ dsn, sendDefaultPii: false, environment: __DEV__ ? 'development' : 'production' });
  return true;
}
