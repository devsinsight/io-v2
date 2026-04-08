/**
 * Card Processor Server
 * Entry point for the card processor consumer service
 */

import { loadConfig } from './config/config.js';
import { createLogger } from './infrastructure/logger.js';
import { Database } from './infrastructure/database.js';
import { KafkaConsumerClient } from './infrastructure/kafka-consumer.js';
import { KafkaProducerClient } from './infrastructure/kafka-producer.js';
import { Metrics } from './infrastructure/metrics.js';
import { ProcessorSimulator } from './infrastructure/processor-simulator.js';
import { RetryPolicy } from './infrastructure/retry-policy.js';
import { PostgresIssuedCardRepository } from './infrastructure/issued-card.repository.impl.js';
import { ProcessCardRequestUseCase } from './application/process-card-request.use-case.js';
import { createHealthServer } from './presentation/health-server.js';

async function start() {
  // Load configuration
  const config = loadConfig();

  // Create logger
  const logger = createLogger(config);

  let healthServer: Awaited<ReturnType<typeof createHealthServer>> | undefined;

  try {
    logger.info('Initializing Card Processor service...');

    // Initialize infrastructure
    const database = new Database(config, logger);
    const kafkaProducer = new KafkaProducerClient(config, logger);
    const metrics = new Metrics();
    const processorSimulator = new ProcessorSimulator(config.processor, logger);
    const retryPolicy = new RetryPolicy(config.retry, logger);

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
    const issuedCardRepository = new PostgresIssuedCardRepository(database, logger);

    // Create use cases
    const processCardRequestUseCase = new ProcessCardRequestUseCase(
      issuedCardRepository,
      kafkaProducer,
      processorSimulator,
      retryPolicy,
      logger,
      metrics,
      config
    );

    // Create Kafka consumer
    const kafkaConsumer = new KafkaConsumerClient(
      config,
      logger,
      metrics,
      processCardRequestUseCase
    );

    // Connect and subscribe consumer
    await kafkaConsumer.connect();
    await kafkaConsumer.subscribe();
    logger.info('Kafka consumer connected and subscribed');

    // Start health HTTP server
    healthServer = await createHealthServer(config.port, config.host, logger, {
      database,
      kafkaConsumer,
      kafkaProducer,
      metrics,
    });

    logger.info(
      { port: config.port, host: config.host },
      'Health server started'
    );

    // Start consuming messages
    await kafkaConsumer.start();
    logger.info('Kafka consumer started processing messages');

    // Graceful shutdown
    const signals = ['SIGINT', 'SIGTERM'];
    signals.forEach((signal) => {
      process.on(signal, async () => {
        logger.info({ signal }, 'Shutdown signal received');

        try {
          // Stop consuming new messages
          await kafkaConsumer.disconnect();

          // Close health server
          if (healthServer) {
            await healthServer.close();
          }

          // Disconnect producer
          await kafkaProducer.disconnect();

          // Close database
          await database.close();

          logger.info('Graceful shutdown completed');
          process.exit(0);
        } catch (error) {
          logger.error({ error }, 'Error during shutdown');
          process.exit(1);
        }
      });
    });

    logger.info(
      {
        nodeEnv: config.nodeEnv,
        groupId: config.kafkaGroupId,
        topic: config.kafkaTopicCardRequested,
      },
      'Card Processor service started successfully'
    );
  } catch (error) {
    logger.error({ error }, 'Failed to start Card Processor service');
    process.exit(1);
  }
}

// Start the service
start();
