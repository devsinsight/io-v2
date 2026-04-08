/**
 * Configuration management for Card Processor Service
 */

export interface RetryConfig {
  maxAttempts: number;
  delays: number[]; // in milliseconds
}

export interface ProcessorConfig {
  deterministic: boolean;
  successRate: number;
  minLatencyMs: number;
  maxLatencyMs: number;
}

export interface Config {
  // Server (for health HTTP endpoints)
  port: number;
  host: string;
  nodeEnv: string;

  // Database
  databaseUrl: string;

  // Kafka
  kafkaBrokers: string[];
  kafkaClientId: string;
  kafkaGroupId: string;
  kafkaTopicCardRequested: string;
  kafkaTopicCardsIssued: string;
  kafkaTopicCardRequestedDLQ: string;

  // Processing
  processor: ProcessorConfig;

  // Retry
  retry: RetryConfig;

  // Logging
  logLevel: string;
  logPretty: boolean;

  // Metrics
  metricsEnabled: boolean;
}

/**
 * Parse retry delays from environment variable
 */
function parseRetryDelays(delaysString: string): number[] {
  return delaysString.split(',').map((d) => parseInt(d.trim(), 10));
}

/**
 * Load and validate configuration from environment
 */
export function loadConfig(): Config {
  const config: Config = {
    // Server
    port: parseInt(process.env.CARD_PROCESSOR_PORT || '3001', 10),
    host: process.env.CARD_PROCESSOR_HOST || '0.0.0.0',
    nodeEnv: process.env.NODE_ENV || 'development',

    // Database
    databaseUrl:
      process.env.DATABASE_URL || 'postgresql://iouser:iopassword@localhost:5432/io_cards',

    // Kafka
    kafkaBrokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
    kafkaClientId: process.env.KAFKA_CLIENT_ID || 'card-processor',
    kafkaGroupId: process.env.KAFKA_GROUP_ID_PROCESSOR || 'card-processor-group',
    kafkaTopicCardRequested: process.env.KAFKA_TOPIC_CARD_REQUESTED || 'io.card.requested.v1',
    kafkaTopicCardsIssued: process.env.KAFKA_TOPIC_CARDS_ISSUED || 'io.cards.issued.v1',
    kafkaTopicCardRequestedDLQ:
      process.env.KAFKA_TOPIC_CARD_REQUESTED_DLQ || 'io.card.requested.v1.dlq',

    // Processing
    processor: {
      deterministic: process.env.PROCESSOR_DETERMINISTIC === 'true',
      successRate: parseFloat(process.env.PROCESSOR_SUCCESS_RATE || '0.7'),
      minLatencyMs: parseInt(process.env.PROCESSOR_MIN_LATENCY_MS || '200', 10),
      maxLatencyMs: parseInt(process.env.PROCESSOR_MAX_LATENCY_MS || '500', 10),
    },

    // Retry
    retry: {
      maxAttempts: parseInt(process.env.RETRY_MAX_ATTEMPTS || '3', 10),
      delays: parseRetryDelays(process.env.RETRY_DELAYS_MS || '1000,2000,4000'),
    },

    // Logging
    logLevel: process.env.LOG_LEVEL || 'info',
    logPretty: process.env.LOG_PRETTY === 'true',

    // Metrics
    metricsEnabled: process.env.PROMETHEUS_METRICS_ENABLED !== 'false',
  };

  // Validate critical config
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }

  if (config.kafkaBrokers.length === 0) {
    throw new Error('KAFKA_BROKERS is required');
  }

  if (config.retry.delays.length !== config.retry.maxAttempts) {
    throw new Error(
      `RETRY_DELAYS_MS must have exactly ${config.retry.maxAttempts} values (one per attempt)`
    );
  }

  return config;
}
