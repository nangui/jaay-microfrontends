import { Logger } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { waitUntil } from '@vercel/functions';

/** Where unexpected errors (5xx) go. Expected refusals (4xx) are not errors. */
export interface ErrorReporter {
  report(error: unknown): void;
}

export const ERROR_REPORTER = Symbol('ERROR_REPORTER');

/**
 * @sentry/node with an explicit capture from the API's exception filter: the Nest SDK documents
 * neither @nestjs/platform-node nor an ESM start on Vercel. No DSN (tests, local): logs only.
 */
export class SentryReporter implements ErrorReporter {
  private readonly logger = new Logger('Error');
  private readonly enabled: boolean;

  constructor() {
    const dsn = process.env.SENTRY_DSN;
    this.enabled = Boolean(dsn);
    if (dsn) {
      Sentry.init({
        dsn,
        environment: process.env.VERCEL_ENV ?? 'development',
        tracesSampleRate: 0,
        // The error and its stack are enough. Request bodies hold passwords (signup, login),
        // headers hold tokens: nothing from requests is collected.
        dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
      });
    }
  }

  report(error: unknown): void {
    this.logger.error(error);
    if (!this.enabled) return;
    Sentry.captureException(error);
    // On Vercel, the function may freeze after the response: let the event leave first.
    if (process.env.VERCEL) waitUntil(Sentry.flush(2000));
  }
}
