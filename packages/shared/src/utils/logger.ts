/**
 * Logger utility
 * Simple structured logging interface (to be implemented by services using Pino)
 */

/**
 * Log level type
 */
export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

/**
 * Log context - additional fields for structured logging
 */
export interface LogContext {
  requestId?: string;
  correlationId?: string;
  causationId?: string;
  service?: string;
  [key: string]: unknown;
}

/**
 * Logger interface
 * Services should implement this using Pino or another logger
 */
export interface Logger {
  trace(context: LogContext, message: string): void;
  debug(context: LogContext, message: string): void;
  info(context: LogContext, message: string): void;
  warn(context: LogContext, message: string): void;
  error(context: LogContext, message: string): void;
  fatal(context: LogContext, message: string): void;
}

/**
 * Console logger implementation (fallback for tests)
 */
export class ConsoleLogger implements Logger {
  constructor(private readonly serviceName: string) {}

  private log(level: LogLevel, context: LogContext, message: string): void {
    const timestamp = new Date().toISOString();
    console.log(
      JSON.stringify({
        level,
        time: timestamp,
        service: this.serviceName,
        ...context,
        msg: message,
      })
    );
  }

  trace(context: LogContext, message: string): void {
    this.log('trace', context, message);
  }

  debug(context: LogContext, message: string): void {
    this.log('debug', context, message);
  }

  info(context: LogContext, message: string): void {
    this.log('info', context, message);
  }

  warn(context: LogContext, message: string): void {
    this.log('warn', context, message);
  }

  error(context: LogContext, message: string): void {
    this.log('error', context, message);
  }

  fatal(context: LogContext, message: string): void {
    this.log('fatal', context, message);
  }
}
