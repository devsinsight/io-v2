/**
 * Schema validation tests
 */

import { describe, it, expect } from '@jest/globals';
import {
  CustomerSchema,
  ProductSchema,
  CreateCardRequestSchema,
  CardRequestedEventDataSchema,
} from './schemas';

describe('CustomerSchema', () => {
  it('should validate a valid customer', () => {
    const validCustomer = {
      documentType: 'DNI' as const,
      documentNumber: '12345678',
      fullName: 'John Doe',
      age: 30,
      email: 'john@example.com',
    };

    const result = CustomerSchema.safeParse(validCustomer);
    expect(result.success).toBe(true);
  });

  it('should reject invalid DNI format', () => {
    const invalidCustomer = {
      documentType: 'DNI' as const,
      documentNumber: '123',
      fullName: 'John Doe',
      age: 30,
      email: 'john@example.com',
    };

    const result = CustomerSchema.safeParse(invalidCustomer);
    expect(result.success).toBe(false);
  });

  it('should reject age below 18', () => {
    const invalidCustomer = {
      documentType: 'DNI' as const,
      documentNumber: '12345678',
      fullName: 'John Doe',
      age: 17,
      email: 'john@example.com',
    };

    const result = CustomerSchema.safeParse(invalidCustomer);
    expect(result.success).toBe(false);
  });

  it('should reject invalid email', () => {
    const invalidCustomer = {
      documentType: 'DNI' as const,
      documentNumber: '12345678',
      fullName: 'John Doe',
      age: 30,
      email: 'invalid-email',
    };

    const result = CustomerSchema.safeParse(invalidCustomer);
    expect(result.success).toBe(false);
  });

  it('should trim and lowercase email', () => {
    const customer = {
      documentType: 'DNI' as const,
      documentNumber: '12345678',
      fullName: 'John Doe',
      age: 30,
      email: '  JOHN@EXAMPLE.COM  ',
    };

    const result = CustomerSchema.safeParse(customer);
    if (result.success) {
      expect(result.data.email).toBe('john@example.com');
    }
  });
});

describe('ProductSchema', () => {
  it('should validate VISA with PEN', () => {
    const validProduct = {
      type: 'VISA' as const,
      currency: 'PEN' as const,
    };

    const result = ProductSchema.safeParse(validProduct);
    expect(result.success).toBe(true);
  });

  it('should validate VISA with USD', () => {
    const validProduct = {
      type: 'VISA' as const,
      currency: 'USD' as const,
    };

    const result = ProductSchema.safeParse(validProduct);
    expect(result.success).toBe(true);
  });

  it('should reject invalid product type', () => {
    const invalidProduct = {
      type: 'MASTERCARD',
      currency: 'PEN',
    };

    const result = ProductSchema.safeParse(invalidProduct);
    expect(result.success).toBe(false);
  });

  it('should reject invalid currency', () => {
    const invalidProduct = {
      type: 'VISA',
      currency: 'EUR',
    };

    const result = ProductSchema.safeParse(invalidProduct);
    expect(result.success).toBe(false);
  });
});

describe('CreateCardRequestSchema', () => {
  it('should validate a complete card request', () => {
    const validRequest = {
      customer: {
        documentType: 'DNI' as const,
        documentNumber: '12345678',
        fullName: 'John Doe',
        age: 30,
        email: 'john@example.com',
      },
      product: {
        type: 'VISA' as const,
        currency: 'PEN' as const,
      },
      forceError: false,
    };

    const result = CreateCardRequestSchema.safeParse(validRequest);
    expect(result.success).toBe(true);
  });

  it('should default forceError to false', () => {
    const requestWithoutForceError = {
      customer: {
        documentType: 'DNI' as const,
        documentNumber: '12345678',
        fullName: 'John Doe',
        age: 30,
        email: 'john@example.com',
      },
      product: {
        type: 'VISA' as const,
        currency: 'USD' as const,
      },
    };

    const result = CreateCardRequestSchema.safeParse(requestWithoutForceError);
    if (result.success) {
      expect(result.data.forceError).toBe(false);
    }
  });
});
