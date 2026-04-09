/**
 * Metrics routes
 * Prometheus metrics endpoint
 */

import { FastifyInstance, FastifyReply } from 'fastify';
import { Metrics } from '../../infrastructure/metrics';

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
  fastify.get('/metrics', async (_, reply: FastifyReply) => {
    const metrics = await options.metrics.getMetrics();
    return reply
      .code(200)
      .header('Content-Type', options.metrics.getContentType())
      .send(metrics);
  });
}
