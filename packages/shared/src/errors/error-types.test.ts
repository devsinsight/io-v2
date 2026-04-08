/**
 * Error types tests
 */

import { describe, it, expect } from '@jest/globals';
import {
  ApplicationError,
  ValidationError,
  DuplicateCustomerError,
  NotFoundError,
  ServiceUnavailableError,
  DatabaseError,
  MessagingError,
  CardProcessingError,
  isApplicationError,
  serializeError,
} from './error-types';

describe('Error Types', () => {
  describe('ApplicationError', () => {
    it('should create error with correct properties', () => {
      const error = new ApplicationError('Test error', 500, 'TEST_ERROR');
      expect(error.message).toBe('Test error');
      expect(error.statusCode).toBe(500);
      expect(error.code).toBe('TEST_ERROR');
      expect(error.name).toBe('ApplicationError');
    });

    it('should default to status 500', () => {
      const error = new ApplicationError('Test error');
      expect(error.statusCode).toBe(500);
    });
  });

  describe('ValidationError', () => {
    it('should have status 400 and correct code', () => {
      const error = new ValidationError('Invalid input');
      expect(error.statusCode).toBe(400);
      expect(error.code).toBe('VALIDATION_ERROR');
    });

    it('should accept details', () => {
      const details = { field: 'email', reason: 'invalid format' };
      const error = new ValidationError('Invalid email', details);
      expect(error.details).toEqual(details);
    });
  });

  describe('DuplicateCustomerError', () => {
    it('should have status 409 and correct code', () => {
      const error = new DuplicateCustomerError();
      expect(error.statusCode).toBe(409);
      expect(error.code).toBe('DUPLICATE_CUSTOMER');
    });

    it('should have default message', () => {
      const error = new DuplicateCustomerError();
      expect(error.message).toBe('Customer already has a card request');
    });
  });

  describe('NotFoundError', () => {
    it('should have status 404 and correct code', () => {
      const error = new NotFoundError();
      expect(error.statusCode).toBe(404);
      expect(error.code).toBe('NOT_FOUND');
    });
  });

  describe('ServiceUnavailableError', () => {
    it('should have status 503 and correct code', () => {
      const error = new ServiceUnavailableError();
      expect(error.statusCode).toBe(503);
      expect(error.code).toBe('SERVICE_UNAVAILABLE');
    });
  });

  describe('DatabaseError', () => {
    it('should have status 500 and correct code', () => {
      const error = new DatabaseError('Connection failed');
      expect(error.statusCode).toBe(500);
      expect(error.code).toBe('DATABASE_ERROR');
    });
  });

  describe('MessagingError', () => {
    it('should have status 500 and correct code', () => {
      const error = new MessagingError('Kafka connection failed');
      expect(error.statusCode).toBe(500);
      expect(error.code).toBe('MESSAGING_ERROR');
    });
  });

  describe('CardProcessingError', () => {
    it('should have status 500 and correct code', () => {
      const error = new CardProcessingError('Processing failed');
      expect(error.statusCode).toBe(500);
      expect(error.code).toBe('CARD_PROCESSING_ERROR');
    });
  });

  describe('isApplicationError', () => {
    it('should return true for ApplicationError instances', () => {
      const error = new ApplicationError('Test');
      expect(isApplicationError(error)).toBe(true);
    });

    it('should return true for derived error types', () => {
      expect(isApplicationError(new ValidationError('Test'))).toBe(true);
      expect(isApplicationError(new DuplicateCustomerError())).toBe(true);
    });

    it('should return false for standard errors', () => {
      const error = new Error('Test');
      expect(isApplicationError(error)).toBe(false);
    });

    it('should return false for non-errors', () => {
      expect(isApplicationError('string')).toBe(false);
      expect(isApplicationError(null)).toBe(false);
      expect(isApplicationError(undefined)).toBe(false);
    });
  });

  describe('serializeError', () => {
    it('should serialize ApplicationError correctly', () => {
      const error = new ValidationError('Invalid input');
      const serialized = serializeError(error);
      
      expect(serialized.message).toBe('Invalid input');
      expect(serialized.code).toBe('VALIDATION_ERROR');
      expect(serialized.statusCode).toBe(400);
    });

    it('should serialize standard Error correctly', () => {
      const error = new Error('Standard error');
      const serialized = serializeError(error);
      
      expect(serialized.message).toBe('Standard error');
      expect(serialized.code).toBe('INTERNAL_ERROR');
      expect(serialized.statusCode).toBe(500);
    });

    it('should handle non-error values', () => {
      const serialized = serializeError('string error');
      
      expect(serialized.message).toBe('An unexpected error occurred');
      expect(serialized.code).toBe('UNKNOWN_ERROR');
      expect(serialized.statusCode).toBe(500);
    });
  });
});
