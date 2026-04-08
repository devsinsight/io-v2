/**
 * Prometheus metrics for Card Processor
 */

import { Registry, Counter, Histogram, Gauge } from 'prom-client';

export class Metrics {
  public readonly registry: Registry;

  // Kafka consumer metrics
  public readonly kafkaConsumerMessagesTotal: Counter;
  public readonly kafkaConsumerProcessingDuration: Histogram;

  // Card processing metrics
  public readonly cardProcessingAttemptsTotal: Counter;
  public readonly cardProcessingSuccessTotal: Counter;
  public readonly cardProcessingFailureTotal: Counter;
  public readonly cardsIssuedTotal: Counter;

  // Retry metrics
  public readonly retryScheduledTotal: Counter;

  // DLQ metrics
  public readonly dlqPublishedTotal: Counter;

  // Kafka producer metrics
  public readonly kafkaProducerSendTotal: Counter;
  public readonly kafkaProducerSendDuration: Histogram;

  // System metrics
  public readonly databaseConnectionsActive: Gauge;

  constructor() {
    this.registry = new Registry();

    // Kafka consumer metrics
    this.kafkaConsumerMessagesTotal = new Counter({
      name: 'kafka_consumer_messages_total',
      help: 'Total number of messages consumed from Kafka',
      labelNames: ['topic', 'status'],
      registers: [this.registry],
    });

    this.kafkaConsumerProcessingDuration = new Histogram({
      name: 'kafka_consumer_processing_duration_seconds',
      help: 'Duration of message processing',
      labelNames: ['topic'],
      buckets: [0.1, 0.5, 1, 2, 5, 10],
      registers: [this.registry],
    });

    // Card processing metrics
    this.cardProcessingAttemptsTotal = new Counter({
      name: 'card_processing_attempts_total',
      help: 'Total number of card processing attempts',
      labelNames: ['attempt'],
      registers: [this.registry],
    });

    this.cardProcessingSuccessTotal = new Counter({
      name: 'card_processing_success_total',
      help: 'Total number of successful card processing operations',
      registers: [this.registry],
    });

    this.cardProcessingFailureTotal = new Counter({
      name: 'card_processing_failure_total',
      help: 'Total number of failed card processing operations',
      labelNames: ['reason'],
      registers: [this.registry],
    });

    this.cardsIssuedTotal = new Counter({
      name: 'cards_issued_total',
      help: 'Total number of cards successfully issued',
      labelNames: ['currency'],
      registers: [this.registry],
    });

    // Retry metrics
    this.retryScheduledTotal = new Counter({
      name: 'retry_scheduled_total',
      help: 'Total number of retries scheduled',
      labelNames: ['attempt'],
      registers: [this.registry],
    });

    // DLQ metrics
    this.dlqPublishedTotal = new Counter({
      name: 'dlq_published_total',
      help: 'Total number of messages published to DLQ',
      registers: [this.registry],
    });

    // Kafka producer metrics
    this.kafkaProducerSendTotal = new Counter({
      name: 'kafka_producer_send_total',
      help: 'Total number of messages sent to Kafka',
      labelNames: ['topic', 'status'],
      registers: [this.registry],
    });

    this.kafkaProducerSendDuration = new Histogram({
      name: 'kafka_producer_send_duration_seconds',
      help: 'Duration of Kafka producer send operations',
      labelNames: ['topic'],
      buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1],
      registers: [this.registry],
    });

    // System metrics
    this.databaseConnectionsActive = new Gauge({
      name: 'database_connections_active',
      help: 'Number of active database connections',
      registers: [this.registry],
    });
  }

  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }

  getContentType(): string {
    return this.registry.contentType;
  }
}
