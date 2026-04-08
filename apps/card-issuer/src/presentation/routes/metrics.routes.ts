/**
 * Metrics routes
 * Prometheus metrics endpoint
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { Metrics } from '../../infrastructure/metrics.js';

export async function metricsRoutes(
  fastify: FastifyInstance,
  options: {
    metrics: Metrics;
  }
) {
  /**
   * GET /metrics
   * Prometheus metrics endpoint
   */
  fastify.get('/metrics', async (request: FastifyRequest, reply: FastifyReply) => {
    const metrics = await options.metrics.getMetrics();
    return reply
      .code(200)
      .header('Content-Type', options.metrics.getContentType())
      .send(metrics);
  });
}
