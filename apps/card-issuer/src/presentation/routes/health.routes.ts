/**
 * Health and readiness routes
 * Kubernetes-compatible health checks
 */

import { FastifyInstance } from 'fastify';
import { Database } from '../../infrastructure/database.js';
import { KafkaProducerClient } from '../../infrastructure/kafka-producer.js';

export async function healthRoutes(
  fastify: FastifyInstance,
  options: {
    database: Database;
    kafkaProducer: KafkaProducerClient;
  }
) {
  /**
   * GET /health
   * Liveness probe - indicates if the process is alive
   */
  fastify.get(
    '/health',
    {
      schema: {
        description: 'Liveness probe',
        tags: ['health'],
        response: {
          200: {
            description: 'Service is alive',
            type: 'object',
            properties: {
              status: { type: 'string', enum: ['ok'] },
            },
          },
        },
      },
    },
    async (request, reply) => {
      return { status: 'ok' };
    }
  );

  /**
   * GET /ready
   * Readiness probe - indicates if the service is ready to accept traffic
   */
  fastify.get(
    '/ready',
    {
      schema: {
        description: 'Readiness probe',
        tags: ['health'],
        response: {
          200: {
            description: 'Service is ready',
            type: 'object',
            properties: {
              status: { type: 'string', enum: ['ready'] },
              checks: {
                type: 'object',
                properties: {
                  postgres: { type: 'string' },
                  kafka: { type: 'string' },
                },
              },
            },
          },
          503: {
            description: 'Service is not ready',
            type: 'object',
            properties: {
              status: { type: 'string', enum: ['not ready'] },
              checks: {
                type: 'object',
                properties: {
                  postgres: { type: 'string' },
                  kafka: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const checks: Record<string, string> = {};

      // Check PostgreSQL
      try {
        const dbHealthy = await options.database.healthCheck();
        checks.postgres = dbHealthy ? 'ok' : 'error';
      } catch (error) {
        checks.postgres = 'error';
      }

      // Check Kafka Producer
      checks.kafka = options.kafkaProducer.isConnected() ? 'ok' : 'error';

      const allHealthy = Object.values(checks).every((status) => status === 'ok');

      if (allHealthy) {
        return { status: 'ready', checks };
      } else {
        return reply.code(503).send({ status: 'not ready', checks });
      }
    }
  );
}
