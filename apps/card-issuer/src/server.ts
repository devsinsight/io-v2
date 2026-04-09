/**
 * Card Issuer Server
 * Entry point for the card issuer service
 */

import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import { loadConfig } from './config/config';
import { Database } from './infrastructure/database';
import { KafkaProducerClient } from './infrastructure/kafka-producer';
import { Metrics } from './infrastructure/metrics';
import { PostgresCardRequestRepository } from './infrastructure/card-request.repository.impl';
import { CreateCardRequestUseCase } from './application/create-card-request.use-case';
import { GetCardRequestStatusUseCase } from './application/get-card-request-status.use-case';
import { cardRoutes } from './presentation/routes/card.routes';
import { healthRoutes } from './presentation/routes/health.routes';
import { metricsRoutes } from './presentation/routes/metrics.routes';
import { errorHandlerPlugin } from './presentation/plugins/error-handler';
import { requestLoggerPlugin } from './presentation/plugins/request-logger';

async function start() {
  // Load configuration
  const config = loadConfig();

  // Create Fastify instance with inline logger config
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
        service: 'card-issuer',
        environment: config.nodeEnv,
      },
    },
    requestIdHeader: 'x-request-id',
    requestIdLogLabel: 'requestId',
    disableRequestLogging: true, // We handle logging in our plugin
    trustProxy: true,
  });

  const logger = fastify.log;

  try {
    // Register security plugins
    await fastify.register(helmet, {
      contentSecurityPolicy: false, // Disable for metrics endpoint
    });

    await fastify.register(cors, {
      origin: true, // In production, configure specific origins
      credentials: true,
    });

    // Initialize infrastructure
    logger.info('Initializing infrastructure...');

    const database = new Database(config, logger as any);
    const kafkaProducer = new KafkaProducerClient(config, logger as any);
    const metrics = new Metrics();

    // Test database connection
    const dbHealthy = await database.healthCheck();
    if (!dbHealthy) {
      throw new Error('Database health check failed');
    }
    logger.info('Database connection established');

    // Connect Kafka producer
    await kafkaProducer.connect();
    logger.info('Kafka producer connected');

    // Create repositories
    const cardRequestRepository = new PostgresCardRequestRepository(database, logger as any);

    // Create use cases
    const createCardRequestUseCase = new CreateCardRequestUseCase(
      cardRequestRepository,
      kafkaProducer,
      logger as any,
      metrics
    );

    const getCardRequestStatusUseCase = new GetCardRequestStatusUseCase(
      cardRequestRepository,
      logger as any
    );

    // Store dependencies in fastify instance for plugins
    (fastify as any).database = database;
    (fastify as any).kafkaProducer = kafkaProducer;
    (fastify as any).metrics = metrics;

    // Register custom plugins
    await fastify.register(requestLoggerPlugin, { metrics });
    await fastify.register(errorHandlerPlugin);

    // Register routes
    await fastify.register(cardRoutes, {
      createCardRequestUseCase,
      getCardRequestStatusUseCase
    });
    await fastify.register(healthRoutes, { database, kafkaProducer });

    if (config.metricsEnabled) {
      await fastify.register(metricsRoutes, { metrics });
    }

    // Graceful shutdown
    const signals = ['SIGINT', 'SIGTERM'];
    signals.forEach((signal) => {
      process.on(signal, async () => {
        logger.info({ signal }, 'Shutdown signal received');

        try {
          await fastify.close();
          await kafkaProducer.disconnect();
          await database.close();
          logger.info('Graceful shutdown completed');
          process.exit(0);
        } catch (error) {
          logger.error({ error }, 'Error during shutdown');
          process.exit(1);
        }
      });
    });

    // Start server
    await fastify.listen({
      port: config.port,
      host: config.host,
    });

    logger.info(
      {
        port: config.port,
        host: config.host,
        nodeEnv: config.nodeEnv,
      },
      'Card Issuer service started'
    );
  } catch (error) {
    logger.error({ error }, 'Failed to start server');
    process.exit(1);
  }
}

// Start the server
start();
