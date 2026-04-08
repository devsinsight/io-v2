/**
 * Error handler plugin
 * Centralized error handling for consistent error responses
 */

import { FastifyInstance, FastifyError, FastifyRequest, FastifyReply } from 'fastify';
import { isApplicationError, serializeError } from '@io/shared';

export async function errorHandlerPlugin(fastify: FastifyInstance) {
  fastify.setErrorHandler(
    async (error: FastifyError, request: FastifyRequest, reply: FastifyReply) => {
      const requestId = request.id;

      // Log error
      if (isApplicationError(error)) {
        if (error.statusCode >= 500) {
          request.log.error({ err: error, requestId }, 'Application error');
        } else {
          request.log.warn({ err: error, requestId }, 'Client error');
        }
      } else {
        request.log.error({ err: error, requestId }, 'Unhandled error');
      }

      // Update metrics if available
      const metrics = (fastify as any).metrics;
      if (metrics) {
        const statusCode = isApplicationError(error) ? error.statusCode : 500;
        metrics.httpRequestsTotal.inc({
          method: request.method,
          path: request.routeOptions?.url || request.url,
          status: statusCode.toString(),
        });
      }

      // Build error response
      if (isApplicationError(error)) {
        return reply.code(error.statusCode).send({
          statusCode: error.statusCode,
          error: error.code,
          message: error.message,
          requestId,
        });
      }

      // Fastify validation error
      if (error.validation) {
        return reply.code(400).send({
          statusCode: 400,
          error: 'VALIDATION_ERROR',
          message: error.message,
          details: error.validation,
          requestId,
        });
      }

      // Generic error
      const serialized = serializeError(error);
      return reply.code(serialized.statusCode || 500).send({
        statusCode: serialized.statusCode || 500,
        error: serialized.code || 'INTERNAL_ERROR',
        message:
          process.env.NODE_ENV === 'production'
            ? 'An unexpected error occurred'
            : serialized.message,
        requestId,
      });
    }
  );
}
