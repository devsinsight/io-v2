/**
 * Validation schemas using Zod
 * Runtime type validation for requests, events, and domain objects
 */

import { z } from 'zod';

/**
 * DNI validation: 8 digits
 */
const dniRegex = /^\d{8}$/;

/**
 * Email validation
 */
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Customer schema
 */
export const CustomerSchema = z.object({
  documentType: z.literal('DNI'),
  documentNumber: z.string()
    .regex(dniRegex, 'DNI must be exactly 8 digits')
    .trim(),
  fullName: z.string()
    .min(1, 'Full name is required')
    .max(255, 'Full name must not exceed 255 characters')
    .trim(),
  age: z.number()
    .int('Age must be an integer')
    .min(18, 'Customer must be at least 18 years old')
    .max(100, 'Age must not exceed 100'),
  email: z.string()
    .regex(emailRegex, 'Invalid email format')
    .toLowerCase()
    .trim(),
});

/**
 * Product schema
 */
export const ProductSchema = z.object({
  type: z.literal('VISA'),
  currency: z.enum(['PEN', 'USD']),
});

/**
 * Card request payload schema (API request)
 */
export const CreateCardRequestSchema = z.object({
  customer: CustomerSchema,
  product: ProductSchema,
  forceError: z.boolean().default(false),
});

/**
 * Card request event data schema
 */
export const CardRequestedEventDataSchema = z.object({
  requestId: z.string().uuid(),
  customer: CustomerSchema,
  product: ProductSchema,
  forceError: z.boolean(),
  status: z.literal('PENDING'),
  createdAt: z.string().datetime(),
});

/**
 * Issued card schema
 */
export const IssuedCardSchema = z.object({
  cardId: z.string().uuid(),
  cardNumber: z.string().length(16, 'Card number must be 16 digits'),
  expirationDate: z.string().regex(/^\d{2}\/\d{4}$/, 'Expiration date must be MM/YYYY format'),
  cvv: z.string().regex(/^\d{3,4}$/, 'CVV must be 3 or 4 digits'),
});

/**
 * Card issued event data schema
 */
export const CardIssuedEventDataSchema = z.object({
  requestId: z.string().uuid(),
  card: IssuedCardSchema,
  customer: CustomerSchema,
  product: ProductSchema,
  issuedAt: z.string().datetime(),
});

/**
 * Event envelope schema (generic)
 */
export const EventEnvelopeSchema = z.object({
  id: z.string().uuid(),
  source: z.string().min(1),
  type: z.string().min(1),
  timestamp: z.string().datetime(),
  requestId: z.string().uuid(),
  causationId: z.string().uuid().optional(),
  correlationId: z.string().uuid().optional(),
  data: z.unknown(),
  metadata: z.record(z.unknown()).optional(),
});

/**
 * Card requested event schema (complete)
 */
export const CardRequestedEventSchema = EventEnvelopeSchema.extend({
  type: z.literal('io.card.requested.v1'),
  data: CardRequestedEventDataSchema,
});

/**
 * Card issued event schema (complete)
 */
export const CardIssuedEventSchema = EventEnvelopeSchema.extend({
  type: z.literal('io.cards.issued.v1'),
  data: CardIssuedEventDataSchema,
});

/**
 * DLQ event data schema
 */
export const DLQEventDataSchema = z.object({
  requestId: z.string().uuid(),
  reason: z.string().min(1),
  attempts: z.number().int().min(0),
  lastError: z.string(),
  failedAt: z.string().datetime(),
  originalEvent: CardRequestedEventSchema,
});

/**
 * DLQ event schema (complete)
 */
export const DLQEventSchema = EventEnvelopeSchema.extend({
  type: z.literal('io.card.requested.v1.dlq'),
  data: DLQEventDataSchema,
});

/**
 * Export types inferred from schemas
 */
export type CustomerInput = z.input<typeof CustomerSchema>;
export type CustomerOutput = z.output<typeof CustomerSchema>;

export type ProductInput = z.input<typeof ProductSchema>;
export type ProductOutput = z.output<typeof ProductSchema>;

export type CreateCardRequestInput = z.input<typeof CreateCardRequestSchema>;
export type CreateCardRequestOutput = z.output<typeof CreateCardRequestSchema>;
