/**
 * Retry Policy
 * Implements exponential backoff retry logic
 */

import { RetryConfig } from '../config/config.js';
import { Logger } from './logger.js';

export interface RetryResult<T> {
  success: boolean;
  result?: T;
  attempts: number;
  lastError?: Error;
}

export class RetryPolicy {
  constructor(
    private readonly config: RetryConfig,
    private readonly logger: Logger
  ) {}

  /**
   * Execute function with retry logic
   */
  async execute<T>(
    fn: () => Promise<T>,
    context: { requestId: string; operation: string }
  ): Promise<RetryResult<T>> {
    let attempt = 0;
    let lastError: Error | undefined;

    while (attempt < this.config.maxAttempts) {
      attempt++;

      try {
        this.logger.info(
          { requestId: context.requestId, attempt, maxAttempts: this.config.maxAttempts },
          `${context.operation}: Attempt ${attempt}`
        );

        const result = await fn();

        this.logger.info(
          { requestId: context.requestId, attempt },
          `${context.operation}: Success on attempt ${attempt}`
        );

        return {
          success: true,
          result,
          attempts: attempt,
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        this.logger.warn(
          {
            requestId: context.requestId,
            attempt,
            maxAttempts: this.config.maxAttempts,
            error: lastError.message,
          },
          `${context.operation}: Failed on attempt ${attempt}`
        );

        // If not the last attempt, wait before retrying
        if (attempt < this.config.maxAttempts) {
          const delay = this.config.delays[attempt - 1];
          
          if (delay === undefined) {
            throw new Error(`No delay configured for attempt ${attempt}`);
          }

          this.logger.debug(
            { requestId: context.requestId, attempt, delay },
            `Waiting ${delay}ms before retry`
          );

          await this.sleep(delay);
        }
      }
    }

    this.logger.error(
      {
        requestId: context.requestId,
        attempts: attempt,
        error: lastError?.message,
      },
      `${context.operation}: All ${attempt} attempts exhausted`
    );

    return {
      success: false,
      attempts: attempt,
      lastError,
    };
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
