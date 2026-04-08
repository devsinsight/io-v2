/**
 * Request logger plugin
 * Logs HTTP requests with timing and correlation IDs
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

export async function requestLoggerPlugin(fastify: FastifyInstance) {
  // Log request start
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    request.log.info(
      {
        requestId: request.id,
        method: request.method,
        url: request.url,
        userAgent: request.headers['user-agent'],
      },
      'Request received'
    );
  });

  // Log request completion
  fastify.addHook('onResponse', async (request: FastifyRequest, reply: FastifyReply) => {
    request.log.info(
      {
        requestId: request.id,
        method: request.method,
        url: request.url,
        statusCode: reply.statusCode,
        responseTime: reply.elapsedTime,
      },
      'Request completed'
    );

    // Update metrics if available
    const metrics = (fastify as any).metrics;
    if (metrics) {
      metrics.httpRequestsTotal.inc({
        method: request.method,
        path: request.routeOptions?.url || request.url,
        status: reply.statusCode.toString(),
      });

      metrics.httpRequestDuration.observe(
        {
          method: request.method,
          path: request.routeOptions?.url || request.url,
        },
        reply.elapsedTime / 1000
      );
    }
  });
}
