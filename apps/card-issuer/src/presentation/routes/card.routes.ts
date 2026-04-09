/**
 * Card routes
 * HTTP endpoints for card issuance
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import {
  CreateCardRequestSchema,
  CreateCardRequestDTO,
  ValidationError,
} from '@io/shared';
import { CreateCardRequestUseCase } from '../../application/create-card-request.use-case';
import { GetCardRequestStatusUseCase } from '../../application/get-card-request-status.use-case';

export async function cardRoutes(
  fastify: FastifyInstance,
  options: {
    createCardRequestUseCase: CreateCardRequestUseCase;
    getCardRequestStatusUseCase: GetCardRequestStatusUseCase;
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

  /**
   * GET /cards/status/:requestId
   * Get the status of a card request
   */
  fastify.get(
    '/cards/status/:requestId',
    {
      schema: {
        params: {
          type: 'object',
          required: ['requestId'],
          properties: {
            requestId: { type: 'string', format: 'uuid' },
          },
        },
        response: {
          200: {
            description: 'Card request status',
            type: 'object',
            properties: {
              requestId: { type: 'string', format: 'uuid' },
              status: { type: 'string', enum: ['PENDING', 'PROCESSING', 'ISSUED', 'FAILED'] },
              attempts: { type: 'number' },
              lastError: { type: 'string' },
              createdAt: { type: 'string', format: 'date-time' },
              updatedAt: { type: 'string', format: 'date-time' },
            },
          },
          404: {
            description: 'Card request not found',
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
    async (request: FastifyRequest<{ Params: { requestId: string } }>, reply: FastifyReply) => {
      const { requestId } = request.params;

      const result = await options.getCardRequestStatusUseCase.execute(requestId);

      if (!result) {
        return reply.code(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: `Card request with ID ${requestId} not found`,
        });
      }

      return reply.code(200).send(result);
    }
  );
}
