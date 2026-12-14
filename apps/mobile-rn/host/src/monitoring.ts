// Sentry's React Native SDK: errors, and the activation_to_screen metric (plan decision 8). No
// tracing and no replay. The DSN comes at build time (src/config.ts); without one, nothing is sent.
import * as Sentry from '@sentry/react-native';

export function startMonitoring(dsn: string): boolean {
  if (!dsn) return false;
  Sentry.init({ dsn, sendDefaultPii: false, environment: __DEV__ ? 'development' : 'production' });
  return true;
}

/** What the app reports besides errors; injected, so tests and services never touch Sentry. */
export interface Monitor {
  /** From the API's `emittedAt` to the commit that shows the module, in ms. */
  activationToScreen(ms: number): void;
  /** A realtime message of a version this app does not read. */
  ignoredMessage(version: unknown): void;
}

export const sentryMonitor: Monitor = {
  activationToScreen: (ms) =>
    Sentry.metrics.distribution('activation_to_screen', ms, { unit: 'millisecond', attributes: { stack: 'react-native' } }),
  ignoredMessage: (version) => void Sentry.captureMessage(`Realtime message of unknown version ignored: v=${String(version)}`, 'warning'),
};
