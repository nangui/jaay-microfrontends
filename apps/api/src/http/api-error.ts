import { Catch, HttpException, Inject, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { ERROR_REPORTER, type ErrorReporter } from '../observability/sentry.js';

export type ErrorCode =
  | 'invalid' | 'unauthorized' | 'token_expired' | 'bad_refresh' | 'bad_credentials' | 'forbidden' | 'read_only' | 'module_inactive'
  | 'not_found' | 'login_taken' | 'already_active' | 'bad_signature' | 'no_billing' | 'too_many_attempts' | 'out_of_stock' | 'exceeds_balance' | 'idempotency_mismatch'
  | 'internal';

/** Fields the contract allows next to code and message (Error schema). */
export interface ErrorDetails {
  productId?: string;
}

/** An error the contract names: answered as { error: { code, message, ...details } }. */
export class ApiError extends HttpException {
  constructor(status: number, readonly code: ErrorCode, message: string, readonly details: ErrorDetails = {}) {
    super(message, status);
  }
}

/** A key sent again with a request other than the one it recorded: a client bug, never replayed. */
export const idempotencyMismatch = () => new ApiError(422, 'idempotency_mismatch', 'This Idempotency-Key was used for another request');

const BY_STATUS: Record<number, ErrorCode> = {
  400: 'invalid', 401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 413: 'invalid', 415: 'invalid', 422: 'invalid',
};

/**
 * Postgres errors that only bad input can cause: a NUL character in text (22021), a row whose
 * shop is gone (23503, e.g. a token outliving its shop). Drizzle keeps the pg error as cause.
 */
const BY_PG_CODE: Record<string, [number, ErrorCode, string]> = {
  '22021': [422, 'invalid', 'Text must not contain a NUL character'],
  '23503': [404, 'not_found', 'No such shop'],
};
const pgCode = (err: unknown) => (err as { cause?: { code?: unknown } })?.cause?.code ?? (err as { code?: unknown })?.code;

/**
 * A failed Drizzle query carries its parameters (logins, password hashes) in its message, and
 * Postgres may quote a value in its own: keep the SQL text, the Postgres code and the stack only.
 */
function redact(err: unknown): unknown {
  const { query, params } = (err ?? {}) as { query?: unknown; params?: unknown };
  if (typeof query !== 'string' || !Array.isArray(params)) return err;
  const code = pgCode(err);
  const safe = new Error(`Failed query${typeof code === 'string' ? ` (${code})` : ''}: ${query}`);
  safe.name = (err as Error).name;
  const frames = ((err as Error).stack ?? '').split('\n').filter((line) => line.trimStart().startsWith('at '));
  safe.stack = [`${safe.name}: ${safe.message}`, ...frames].join('\n');
  return safe;
}

/** The body parser's own errors (size, encoding) carry a 4xx status and expose: true. */
const clientStatus = (err: unknown) => {
  const { status, expose } = (err ?? {}) as { status?: unknown; expose?: unknown };
  return expose === true && typeof status === 'number' && status >= 400 && status < 500 ? status : null;
};

/** Every error leaves in the contract's shape; unexpected ones as 500 internal, without details, reported to Sentry. */
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  constructor(
    private readonly adapterHost: HttpAdapterHost,
    @Inject(ERROR_REPORTER) private readonly reporter: ErrorReporter
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    let status = 500;
    let error: { code: ErrorCode; message: string } & ErrorDetails = { code: 'internal', message: 'Internal error' };
    if (exception instanceof ApiError) {
      status = exception.getStatus();
      error = { code: exception.code, message: exception.message, ...exception.details };
    } else if (exception instanceof HttpException && BY_STATUS[exception.getStatus()]) {
      status = exception.getStatus();
      error = { code: BY_STATUS[status], message: exception.message };
    } else if (typeof pgCode(exception) === 'string' && BY_PG_CODE[pgCode(exception) as string]) {
      const [s, code, message] = BY_PG_CODE[pgCode(exception) as string];
      status = s;
      error = { code, message };
    } else if (clientStatus(exception)) {
      status = clientStatus(exception)!;
      error = { code: BY_STATUS[status] ?? 'invalid', message: 'Request refused' };
    } else {
      this.reporter.report(redact(exception));
    }
    this.adapterHost.httpAdapter.reply(host.switchToHttp().getResponse(), { error }, status);
  }
}
