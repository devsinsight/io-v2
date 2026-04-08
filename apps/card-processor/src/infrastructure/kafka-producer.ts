/**
 * Kafka Producer for card-processor
 * Publishes issued cards and DLQ events
 */

import { Kafka, Producer, ProducerRecord } from 'kafkajs';
import { Config } from '../config/config.js';
import { Logger } from './logger.js';
import { EventEnvelope } from '@io/shared';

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
  }

  async connect(): Promise<void> {
    if (this.connected) return;

    try {
      await this.producer.connect();
      this.connected = true;
      this.logger.info('Kafka producer initialized');
    } catch (error) {
      this.logger.error({ error }, 'Failed to connect Kafka producer');
      throw error;
    }
  }

  async publishEvent<T>(topic: string, event: EventEnvelope<T>): Promise<void> {
    if (!this.connected) {
      throw new Error('Kafka producer not connected');
    }

    const message = {
      key: event.requestId,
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
        { error, topic, eventId: event.id, requestId: event.requestId },
        'Failed to publish event to Kafka'
      );
      throw error;
    }
  }

  async publishCardIssuedEvent(event: EventEnvelope<any>): Promise<void> {
    await this.publishEvent(this.config.kafkaTopicCardsIssued, event);
  }

  async publishDLQEvent(event: EventEnvelope<any>): Promise<void> {
    await this.publishEvent(this.config.kafkaTopicCardRequestedDLQ, event);
  }

  isConnected(): boolean {
    return this.connected;
  }

  async disconnect(): Promise<void> {
    if (!this.connected) return;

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
