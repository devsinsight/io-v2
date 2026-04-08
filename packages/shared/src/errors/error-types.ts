/**
 * Custom Error Types
 * Domain-specific errors with appropriate HTTP status codes
 */

/**
 * Base application error
 */
export class ApplicationError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 500,
    public readonly code: string = 'INTERNAL_ERROR',
    public readonly details?: unknown
  ) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Validation error (400)
 */
export class ValidationError extends ApplicationError {
  constructor(message: string, details?: unknown) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

/**
 * Duplicate customer error (409)
 * Thrown when a customer already has a card request
 */
export class DuplicateCustomerError extends ApplicationError {
  constructor(
    message: string = 'Customer already has a card request',
    details?: unknown
  ) {
    super(message, 409, 'DUPLICATE_CUSTOMER', details);
  }
}

/**
 * Resource not found error (404)
 */
export class NotFoundError extends ApplicationError {
  constructor(message: string = 'Resource not found', details?: unknown) {
    super(message, 404, 'NOT_FOUND', details);
  }
}

/**
 * Service unavailable error (503)
 * Thrown when a dependency is not available
 */
export class ServiceUnavailableError extends ApplicationError {
  constructor(message: string = 'Service temporarily unavailable', details?: unknown) {
    super(message, 503, 'SERVICE_UNAVAILABLE', details);
  }
}

/**
 * Database error (500)
 */
export class DatabaseError extends ApplicationError {
  constructor(message: string, details?: unknown) {
    super(message, 500, 'DATABASE_ERROR', details);
  }
}

/**
 * Kafka/messaging error (500)
 */
export class MessagingError extends ApplicationError {
  constructor(message: string, details?: unknown) {
    super(message, 500, 'MESSAGING_ERROR', details);
  }
}

/**
 * Card processing error (500)
 * Thrown when card processing fails
 */
export class CardProcessingError extends ApplicationError {
  constructor(message: string, details?: unknown) {
    super(message, 500, 'CARD_PROCESSING_ERROR', details);
  }
}

/**
 * Type guard to check if error is ApplicationError
 */
export function isApplicationError(error: unknown): error is ApplicationError {
  return error instanceof ApplicationError;
}

/**
 * Safe error serializer for logging and API responses
 * Removes sensitive information from errors
 */
export function serializeError(error: unknown): {
  message: string;
  code?: string;
  statusCode?: number;
  stack?: string;
} {
  if (isApplicationError(error)) {
    return {
      message: error.message,
      code: error.code,
      statusCode: error.statusCode,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    };
  }

  if (error instanceof Error) {
    return {
      message: error.message,
      code: 'INTERNAL_ERROR',
      statusCode: 500,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    };
  }

  return {
    message: 'An unexpected error occurred',
    code: 'UNKNOWN_ERROR',
    statusCode: 500,
  };
}
