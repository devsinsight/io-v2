/**
 * Kafka Consumer
 * Consumes card requested events and processes them
 */

import { Kafka, Consumer, EachMessagePayload } from 'kafkajs';
import { Config } from '../config/config.js';
import { Logger } from './logger.js';
import { Metrics } from './metrics.js';
import { ProcessCardRequestUseCase } from '../application/process-card-request.use-case.js';
import { CardRequestedEvent, CardRequestedEventSchema } from '@io/shared';

export class KafkaConsumerClient {
  private kafka: Kafka;
  private consumer: Consumer;
  private connected = false;
  private running = false;

  constructor(
    private readonly config: Config,
    private readonly logger: Logger,
    private readonly metrics: Metrics,
    private readonly processCardRequestUseCase: ProcessCardRequestUseCase
  ) {
    this.kafka = new Kafka({
      clientId: config.kafkaClientId,
      brokers: config.kafkaBrokers,
      retry: {
        initialRetryTime: 100,
        retries: 8,
      },
    });

    this.consumer = this.kafka.consumer({
      groupId: config.kafkaGroupId,
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
    });
  }

  async connect(): Promise<void> {
    if (this.connected) return;

    try {
      await this.consumer.connect();
      this.connected = true;
      this.logger.info('Kafka consumer connected');
    } catch (error) {
      this.logger.error({ error }, 'Failed to connect Kafka consumer');
      throw error;
    }
  }

  async subscribe(): Promise<void> {
    try {
      await this.consumer.subscribe({
        topic: this.config.kafkaTopicCardRequested,
        fromBeginning: false,
      });

      this.logger.info(
        { topic: this.config.kafkaTopicCardRequested },
        'Subscribed to Kafka topic'
      );
    } catch (error) {
      this.logger.error({ error }, 'Failed to subscribe to Kafka topic');
      throw error;
    }
  }

  async start(): Promise<void> {
    if (this.running) {
      this.logger.warn('Consumer is already running');
      return;
    }

    try {
      this.running = true;

      await this.consumer.run({
        eachMessage: async (payload: EachMessagePayload) => {
          await this.handleMessage(payload);
        },
      });

      this.logger.info('Kafka consumer started');
    } catch (error) {
      this.running = false;
      this.logger.error({ error }, 'Failed to start Kafka consumer');
      throw error;
    }
  }

  private async handleMessage(payload: EachMessagePayload): Promise<void> {
    const { topic, partition, message } = payload;
    const start = Date.now();

    const requestId =
      message.headers?.['request-id']?.toString() || 'unknown';

    try {
      // Parse message
      if (!message.value) {
        this.logger.warn({ topic, partition, offset: message.offset }, 'Empty message received');
        return;
      }

      const messageString = message.value.toString();
      const event = JSON.parse(messageString) as CardRequestedEvent;

      // Validate event schema
      const validationResult = CardRequestedEventSchema.safeParse(event);
      if (!validationResult.success) {
        this.logger.error(
          {
            requestId,
            error: validationResult.error.message,
            topic,
            partition,
            offset: message.offset,
          },
          'Invalid event schema received'
        );
        // Don't throw - just skip invalid messages
        return;
      }

      this.logger.info(
        {
          requestId: event.data.requestId,
          eventId: event.id,
          topic,
          partition,
          offset: message.offset,
        },
        'Processing card request event'
      );

      // Process the card request
      await this.processCardRequestUseCase.execute(event);

      // Update metrics
      const duration = (Date.now() - start) / 1000;
      this.metrics.kafkaConsumerProcessingDuration.observe({ topic }, duration);

      this.logger.info(
        {
          requestId: event.data.requestId,
          duration,
        },
        'Card request processed successfully'
      );
    } catch (error) {
      this.logger.error(
        {
          error,
          requestId,
          topic,
          partition,
          offset: message.offset,
        },
        'Failed to process message'
      );

      // In production, you might want to:
      // 1. Send to a separate error topic
      // 2. Use dead letter queue
      // 3. Implement circuit breaker
      // For now, we log and continue (message will be reprocessed on restart)
      throw error;
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  isRunning(): boolean {
    return this.running;
  }

  async disconnect(): Promise<void> {
    if (!this.connected) return;

    try {
      this.running = false;
      await this.consumer.disconnect();
      this.connected = false;
      this.logger.info('Kafka consumer disconnected');
    } catch (error) {
      this.logger.error({ error }, 'Error disconnecting Kafka consumer');
      throw error;
    }
  }
}
