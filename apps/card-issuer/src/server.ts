/**
 * Card Issuer Server
 * Entry point for the card issuer service
 */

import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import { loadConfig } from './config/config.js';
import { createLogger } from './infrastructure/logger.js';
import { Database } from './infrastructure/database.js';
import { KafkaProducerClient } from './infrastructure/kafka-producer.js';
import { Metrics } from './infrastructure/metrics.js';
import { PostgresCardRequestRepository } from './infrastructure/card-request.repository.impl.js';
import { CreateCardRequestUseCase } from './application/create-card-request.use-case.js';
import { cardRoutes } from './presentation/routes/card.routes.js';
import { healthRoutes } from './presentation/routes/health.routes.js';
import { metricsRoutes } from './presentation/routes/metrics.routes.js';
import { errorHandlerPlugin } from './presentation/plugins/error-handler.js';
import { requestLoggerPlugin } from './presentation/plugins/request-logger.js';

async function start() {
  // Load configuration
  const config = loadConfig();

  // Create logger
  const logger = createLogger(config);

  // Create Fastify instance
  const fastify = Fastify({
    logger,
    requestIdHeader: 'x-request-id',
    requestIdLogLabel: 'requestId',
    disableRequestLogging: true, // We handle logging in our plugin
    trustProxy: true,
  });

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

    const database = new Database(config, logger);
    const kafkaProducer = new KafkaProducerClient(config, logger);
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
    const cardRequestRepository = new PostgresCardRequestRepository(database, logger);

    // Create use cases
    const createCardRequestUseCase = new CreateCardRequestUseCase(
      cardRequestRepository,
      kafkaProducer,
      logger,
      metrics
    );

    // Store dependencies in fastify instance for plugins
    (fastify as any).database = database;
    (fastify as any).kafkaProducer = kafkaProducer;
    (fastify as any).metrics = metrics;

    // Register custom plugins
    await fastify.register(requestLoggerPlugin);
    await fastify.register(errorHandlerPlugin);

    // Register routes
    await fastify.register(cardRoutes, { createCardRequestUseCase });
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
