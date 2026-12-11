import { Catch, HttpException, Inject, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { ERROR_REPORTER, type ErrorReporter } from '../observability/sentry.js';

export type ErrorCode =
  | 'invalid' | 'unauthorized' | 'bad_credentials' | 'forbidden' | 'read_only' | 'module_inactive'
  | 'not_found' | 'login_taken' | 'already_active' | 'bad_signature' | 'internal';

/** An error the contract names: answered as { error: { code, message } }. */
export class ApiError extends HttpException {
  constructor(status: number, readonly code: ErrorCode, message: string) {
    super(message, status);
  }
}

const BY_STATUS: Record<number, ErrorCode> = { 400: 'invalid', 401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 422: 'invalid' };

/** Every error leaves in the contract's shape; unexpected ones as 500 internal, without details, reported to Sentry. */
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  constructor(
    private readonly adapterHost: HttpAdapterHost,
    @Inject(ERROR_REPORTER) private readonly reporter: ErrorReporter
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    let status = 500;
    let error = { code: 'internal' as ErrorCode, message: 'Internal error' };
    if (exception instanceof ApiError) {
      status = exception.getStatus();
      error = { code: exception.code, message: exception.message };
    } else if (exception instanceof HttpException && BY_STATUS[exception.getStatus()]) {
      status = exception.getStatus();
      error = { code: BY_STATUS[status], message: exception.message };
    } else {
      this.reporter.report(exception);
    }
    this.adapterHost.httpAdapter.reply(host.switchToHttp().getResponse(), { error }, status);
  }
}
