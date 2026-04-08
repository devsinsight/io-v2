/**
 * Configuration management for Card Issuer Service
 * All configuration loaded from environment variables
 */

export interface Config {
  // Server
  port: number;
  host: string;
  nodeEnv: string;

  // Database
  databaseUrl: string;

  // Kafka
  kafkaBrokers: string[];
  kafkaClientId: string;
  kafkaTopicCardRequested: string;

  // Logging
  logLevel: string;
  logPretty: boolean;

  // Metrics
  metricsEnabled: boolean;
}

/**
 * Load and validate configuration from environment
 */
export function loadConfig(): Config {
  const config: Config = {
    // Server
    port: parseInt(process.env.CARD_ISSUER_PORT || '3000', 10),
    host: process.env.CARD_ISSUER_HOST || '0.0.0.0',
    nodeEnv: process.env.NODE_ENV || 'development',

    // Database
    databaseUrl: process.env.DATABASE_URL || 'postgresql://iouser:iopassword@localhost:5432/io_cards',

    // Kafka
    kafkaBrokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
    kafkaClientId: process.env.KAFKA_CLIENT_ID || 'card-issuer',
    kafkaTopicCardRequested: process.env.KAFKA_TOPIC_CARD_REQUESTED || 'io.card.requested.v1',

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

  return config;
}
