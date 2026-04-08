/**
 * Event Builder - Constructs CloudEvents-inspired event envelopes
 * Ensures consistent event structure across all services
 */

import { randomUUID } from 'crypto';
import {
  EventEnvelope,
  CardRequestedEvent,
  CardRequestedEventData,
  CardIssuedEvent,
  CardIssuedEventData,
  DLQEvent,
  DLQEventData,
  EventTypes,
} from '../contracts/events.js';

/**
 * Base event builder options
 */
interface BaseEventOptions {
  source: string;
  requestId: string;
  causationId?: string;
  correlationId?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Event Builder class
 */
export class EventBuilder {
  /**
   * Create a generic event envelope
   */
  static createEnvelope<T>(
    type: string,
    data: T,
    options: BaseEventOptions
  ): EventEnvelope<T> {
    return {
      id: randomUUID(),
      source: options.source,
      type,
      timestamp: new Date().toISOString(),
      requestId: options.requestId,
      causationId: options.causationId,
      correlationId: options.correlationId || options.requestId,
      data,
      metadata: options.metadata,
    };
  }

  /**
   * Create CardRequestedEvent
   */
  static createCardRequestedEvent(
    data: CardRequestedEventData,
    options: Omit<BaseEventOptions, 'requestId'>
  ): CardRequestedEvent {
    return this.createEnvelope(EventTypes.CARD_REQUESTED, data, {
      ...options,
      requestId: data.requestId,
    });
  }

  /**
   * Create CardIssuedEvent
   */
  static createCardIssuedEvent(
    data: CardIssuedEventData,
    options: BaseEventOptions
  ): CardIssuedEvent {
    return this.createEnvelope(EventTypes.CARDS_ISSUED, data, options);
  }

  /**
   * Create DLQEvent
   */
  static createDLQEvent(
    data: DLQEventData,
    options: Omit<BaseEventOptions, 'requestId'>
  ): DLQEvent {
    return this.createEnvelope(EventTypes.CARD_REQUESTED_DLQ, data, {
      ...options,
      requestId: data.requestId,
      causationId: data.originalEvent.id,
      correlationId: data.originalEvent.correlationId || data.requestId,
    });
  }
}
