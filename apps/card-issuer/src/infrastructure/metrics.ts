/**
 * Prometheus metrics
 * Application performance and business metrics
 */

import { Registry, Counter, Histogram, Gauge } from 'prom-client';

export class Metrics {
  public readonly registry: Registry;

  // HTTP metrics
  public readonly httpRequestsTotal: Counter;
  public readonly httpRequestDuration: Histogram;

  // Business metrics
  public readonly cardRequestsCreatedTotal: Counter;
  public readonly cardRequestsDuplicateTotal: Counter;

  // Kafka metrics
  public readonly kafkaProducerSendTotal: Counter;
  public readonly kafkaProducerSendDuration: Histogram;

  // System metrics
  public readonly databaseConnectionsActive: Gauge;

  constructor() {
    this.registry = new Registry();

    // HTTP Request metrics
    this.httpRequestsTotal = new Counter({
      name: 'http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: ['method', 'path', 'status'],
      registers: [this.registry],
    });

    this.httpRequestDuration = new Histogram({
      name: 'http_request_duration_seconds',
      help: 'Duration of HTTP requests in seconds',
      labelNames: ['method', 'path'],
      buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 5],
      registers: [this.registry],
    });

    // Business metrics
    this.cardRequestsCreatedTotal = new Counter({
      name: 'card_requests_created_total',
      help: 'Total number of card requests created',
      labelNames: ['currency'],
      registers: [this.registry],
    });

    this.cardRequestsDuplicateTotal = new Counter({
      name: 'card_requests_duplicate_total',
      help: 'Total number of duplicate card requests rejected',
      registers: [this.registry],
    });

    // Kafka metrics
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

  /**
   * Get metrics in Prometheus format
   */
  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }

  /**
   * Get content type for Prometheus
   */
  getContentType(): string {
    return this.registry.contentType;
  }
}
