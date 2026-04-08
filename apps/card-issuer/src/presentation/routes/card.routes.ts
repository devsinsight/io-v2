/**
 * Card routes
 * HTTP endpoints for card issuance
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import {
  CreateCardRequestSchema,
  CreateCardRequestDTO,
  ValidationError,
  isApplicationError,
} from '@io/shared';
import { CreateCardRequestUseCase } from '../../application/create-card-request.use-case.js';

export async function cardRoutes(
  fastify: FastifyInstance,
  options: {
    createCardRequestUseCase: CreateCardRequestUseCase;
  }
) {
  /**
   * POST /cards/issue
   * Create a new card request
   */
  fastify.post(
    '/cards/issue',
    {
      schema: {
        description: 'Request a new card issuance',
        tags: ['cards'],
        body: {
          type: 'object',
          required: ['customer', 'product'],
          properties: {
            customer: {
              type: 'object',
              required: ['documentType', 'documentNumber', 'fullName', 'age', 'email'],
              properties: {
                documentType: { type: 'string', enum: ['DNI'] },
                documentNumber: { type: 'string', pattern: '^\\d{8}$' },
                fullName: { type: 'string', minLength: 1, maxLength: 255 },
                age: { type: 'integer', minimum: 18, maximum: 100 },
                email: { type: 'string', format: 'email' },
              },
            },
            product: {
              type: 'object',
              required: ['type', 'currency'],
              properties: {
                type: { type: 'string', enum: ['VISA'] },
                currency: { type: 'string', enum: ['PEN', 'USD'] },
              },
            },
            forceError: { type: 'boolean', default: false },
          },
        },
        response: {
          202: {
            description: 'Card request accepted',
            type: 'object',
            properties: {
              requestId: { type: 'string', format: 'uuid' },
              status: { type: 'string', enum: ['PENDING'] },
              message: { type: 'string' },
            },
          },
          400: {
            description: 'Validation error',
            type: 'object',
            properties: {
              statusCode: { type: 'number' },
              error: { type: 'string' },
              message: { type: 'string' },
            },
          },
          409: {
            description: 'Customer already has a card request',
            type: 'object',
            properties: {
              statusCode: { type: 'number' },
              error: { type: 'string' },
              message: { type: 'string' },
            },
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      // Validate request body with Zod
      const validationResult = CreateCardRequestSchema.safeParse(request.body);

      if (!validationResult.success) {
        const errorMessage = validationResult.error.errors
          .map((e) => `${e.path.join('.')}: ${e.message}`)
          .join(', ');

        throw new ValidationError(`Validation failed: ${errorMessage}`, {
          errors: validationResult.error.errors,
        });
      }

      const dto: CreateCardRequestDTO = validationResult.data;

      // Execute use case
      const result = await options.createCardRequestUseCase.execute(dto);

      return reply.code(202).send(result);
    }
  );
}
