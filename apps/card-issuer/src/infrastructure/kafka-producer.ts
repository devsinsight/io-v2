/**
 * Kafka Producer
 * Publishes events to Kafka topics
 */

import { Kafka, Producer, ProducerRecord } from 'kafkajs';
import { Config } from '../config/config.js';
import { Logger } from './logger.js';
import { EventEnvelope, Topics } from '@io/shared';

export class KafkaProducerClient {
  private kafka: Kafka;
  private producer: Producer;
  private connected = false;

  constructor(
    private readonly config: Config,
    private readonly logger: Logger
  ) {
    this.kafka = new Kafka({
      clientId: config.kafkaClientId,
      brokers: config.kafkaBrokers,
      retry: {
        initialRetryTime: 100,
        retries: 8,
      },
    });

    this.producer = this.kafka.producer({
      allowAutoTopicCreation: false,
      transactionTimeout: 30000,
    });

    // Error handling
    this.producer.on('producer.connect', () => {
      this.logger.info('Kafka producer connected');
    });

    this.producer.on('producer.disconnect', () => {
      this.logger.warn('Kafka producer disconnected');
      this.connected = false;
    });

    this.producer.on('producer.network.request_timeout', (payload) => {
      this.logger.error({ payload }, 'Kafka producer request timeout');
    });
  }

  /**
   * Connect to Kafka
   */
  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }

    try {
      await this.producer.connect();
      this.connected = true;
      this.logger.info('Kafka producer initialized');
    } catch (error) {
      this.logger.error({ error }, 'Failed to connect Kafka producer');
      throw error;
    }
  }

  /**
   * Publish an event to a topic
   */
  async publishEvent<T>(topic: string, event: EventEnvelope<T>): Promise<void> {
    if (!this.connected) {
      throw new Error('Kafka producer not connected');
    }

    const message = {
      key: event.requestId, // Use requestId as partition key
      value: JSON.stringify(event),
      headers: {
        'event-id': event.id,
        'event-type': event.type,
        'request-id': event.requestId,
        'correlation-id': event.correlationId || event.requestId,
      },
    };

    try {
      const record: ProducerRecord = {
        topic,
        messages: [message],
      };

      const result = await this.producer.send(record);

      this.logger.info(
        {
          topic,
          eventId: event.id,
          eventType: event.type,
          requestId: event.requestId,
          partition: result[0]?.partition,
          offset: result[0]?.offset,
        },
        'Event published to Kafka'
      );
    } catch (error) {
      this.logger.error(
        {
          error,
          topic,
          eventId: event.id,
          eventType: event.type,
          requestId: event.requestId,
        },
        'Failed to publish event to Kafka'
      );
      throw error;
    }
  }

  /**
   * Publish card requested event
   */
  async publishCardRequestedEvent(event: EventEnvelope<any>): Promise<void> {
    await this.publishEvent(this.config.kafkaTopicCardRequested, event);
  }

  /**
   * Check if producer is connected
   */
  isConnected(): boolean {
    return this.connected;
  }

  /**
   * Disconnect from Kafka
   */
  async disconnect(): Promise<void> {
    if (!this.connected) {
      return;
    }

    try {
      await this.producer.disconnect();
      this.connected = false;
      this.logger.info('Kafka producer disconnected');
    } catch (error) {
      this.logger.error({ error }, 'Error disconnecting Kafka producer');
      throw error;
    }
  }
}
