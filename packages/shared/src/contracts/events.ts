/**
 * Event Contracts - CloudEvents-inspired envelope and domain events
 * All events follow a consistent structure for traceability and observability
 */

/**
 * Base event envelope following CloudEvents specification
 * @see https://cloudevents.io/
 */
export interface EventEnvelope<T = unknown> {
  /** Unique identifier for this event */
  id: string;
  
  /** Source service that produced this event */
  source: string;
  
  /** Event type in reverse-DNS notation */
  type: string;
  
  /** Timestamp when event was created (ISO 8601) */
  timestamp: string;
  
  /** Request ID for correlation across services */
  requestId: string;
  
  /** Causation ID - ID of the event that caused this event */
  causationId?: string;
  
  /** Correlation ID - Original request ID that started the flow */
  correlationId?: string;
  
  /** Event payload */
  data: T;
  
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Customer information
 */
export interface Customer {
  documentType: 'DNI';
  documentNumber: string;
  fullName: string;
  age: number;
  email: string;
}

/**
 * Product information
 */
export interface Product {
  type: 'VISA';
  currency: 'PEN' | 'USD';
}

/**
 * Card request payload
 */
export interface CardRequestPayload {
  customer: Customer;
  product: Product;
  forceError: boolean;
}

/**
 * Card request event data (published to io.card.requested.v1)
 */
export interface CardRequestedEventData extends CardRequestPayload {
  requestId: string;
  status: 'PENDING';
  createdAt: string;
}

/**
 * Complete card request event
 */
export type CardRequestedEvent = EventEnvelope<CardRequestedEventData>;

/**
 * Issued card information
 */
export interface IssuedCard {
  cardId: string;
  cardNumber: string;
  expirationDate: string; // MM/YYYY
  cvv: string;
}

/**
 * Card issued event data (published to io.cards.issued.v1)
 */
export interface CardIssuedEventData {
  requestId: string;
  card: IssuedCard;
  customer: Customer;
  product: Product;
  issuedAt: string;
}

/**
 * Complete card issued event
 */
export type CardIssuedEvent = EventEnvelope<CardIssuedEventData>;

/**
 * DLQ event data (published to io.card.requested.v1.dlq)
 */
export interface DLQEventData {
  requestId: string;
  reason: string;
  attempts: number;
  lastError: string;
  failedAt: string;
  originalEvent: CardRequestedEvent;
}

/**
 * Complete DLQ event
 */
export type DLQEvent = EventEnvelope<DLQEventData>;

/**
 * Event type constants
 */
export const EventTypes = {
  CARD_REQUESTED: 'io.card.requested.v1',
  CARDS_ISSUED: 'io.cards.issued.v1',
  CARD_REQUESTED_DLQ: 'io.card.requested.v1.dlq',
} as const;

/**
 * Topic name constants
 */
export const Topics = {
  CARD_REQUESTED: 'io.card.requested.v1',
  CARDS_ISSUED: 'io.cards.issued.v1',
  CARD_REQUESTED_DLQ: 'io.card.requested.v1.dlq',
} as const;

/**
 * Card request status enum
 */
export enum CardRequestStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  ISSUED = 'ISSUED',
  FAILED = 'FAILED',
}
