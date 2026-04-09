/**
 * Request logger plugin
 * Logs HTTP requests with timing and correlation IDs
 */

import fp from 'fastify-plugin';
import { FastifyInstance, FastifyRequest, FastifyReply, FastifyPluginOptions } from 'fastify';
import { Metrics } from '../../infrastructure/metrics';

interface RequestLoggerOptions extends FastifyPluginOptions {
  metrics: Metrics;
}

async function requestLoggerPluginImpl(
  fastify: FastifyInstance,
  options: RequestLoggerOptions
) {
  const { metrics } = options;

  fastify.log.info('Registering request logger plugin');

  // Log request start and store timestamp
  fastify.addHook('onRequest', async (request: FastifyRequest) => {
    // Store start time for duration calculation
    (request as any).startTime = Date.now();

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
    // Calculate duration in seconds
    const duration = (Date.now() - (request as any).startTime) / 1000;

    request.log.info(
      {
        requestId: request.id,
        method: request.method,
        url: request.url,
        statusCode: reply.statusCode,
        responseTime: duration,
      },
      'Request completed'
    );

    // Update metrics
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
        duration
      );
    }
  });

  fastify.log.info('Request logger plugin registered successfully');
}

// Export as fastify-plugin to ensure it has access to parent scope
export const requestLoggerPlugin = fp(requestLoggerPluginImpl, {
  name: 'request-logger-plugin',
  fastify: '5.x'
});
