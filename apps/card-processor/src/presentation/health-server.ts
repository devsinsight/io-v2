/**
 * Health HTTP Server
 * Lightweight Fastify server for health checks
 */

import Fastify, { FastifyInstance } from 'fastify';
import { Database } from '../infrastructure/database';
import { KafkaConsumerClient } from '../infrastructure/kafka-consumer';
import { KafkaProducerClient } from '../infrastructure/kafka-producer';
import { Metrics } from '../infrastructure/metrics';
import { Config } from '../config/config';

export async function createHealthServer(
  port: number,
  host: string,
  config: Config,
  deps: {
    database: Database;
    kafkaConsumer: KafkaConsumerClient;
    kafkaProducer: KafkaProducerClient;
    metrics: Metrics;
  }
): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: {
      level: config.logLevel,
      transport: config.logPretty
        ? {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'SYS:standard',
              ignore: 'pid,hostname',
            },
          }
        : undefined,
      base: {
        service: 'card-processor-health',
        environment: config.nodeEnv,
      },
    },
    disableRequestLogging: true,
  });

  /**
   * GET /health
   * Liveness probe
   */
  fastify.get('/health', async () => {
    return { status: 'ok' };
  });

  /**
   * GET /ready
   * Readiness probe
   */
  fastify.get('/ready', async (_, reply) => {
    const checks: Record<string, string> = {};

    // Check PostgreSQL
    try {
      const dbHealthy = await deps.database.healthCheck();
      checks.postgres = dbHealthy ? 'ok' : 'error';
    } catch (error) {
      checks.postgres = 'error';
    }

    // Check Kafka Consumer
    checks.kafkaConsumer = deps.kafkaConsumer.isConnected() ? 'ok' : 'error';

    // Check Kafka Producer
    checks.kafkaProducer = deps.kafkaProducer.isConnected() ? 'ok' : 'error';

    const allHealthy = Object.values(checks).every((status) => status === 'ok');

    if (allHealthy) {
      return { status: 'ready', checks };
    } else {
      return reply.code(503).send({ status: 'not ready', checks });
    }
  });

  /**
   * GET /metrics
   * Prometheus metrics endpoint
   */
  fastify.get('/metrics', async (_, reply) => {
    const metricsData = await deps.metrics.getMetrics();
    return reply
      .code(200)
      .header('Content-Type', deps.metrics.getContentType())
      .send(metricsData);
  });

  await fastify.listen({ port, host });

  return fastify;
}
