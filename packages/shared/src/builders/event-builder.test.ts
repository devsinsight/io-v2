/**
 * Event Builder tests
 */

import { describe, it, expect } from '@jest/globals';
import { EventBuilder } from './event-builder';
import { EventTypes, CardRequestStatus } from '../contracts/events';

describe('EventBuilder', () => {
  describe('createCardRequestedEvent', () => {
    it('should create a valid card requested event', () => {
      const requestId = 'test-request-id';
      const data = {
        requestId,
        customer: {
          documentType: 'DNI' as const,
          documentNumber: '12345678',
          fullName: 'John Doe',
          age: 30,
          email: 'john@example.com',
        },
        product: {
          type: 'VISA' as const,
          currency: 'PEN' as const,
        },
        forceError: false,
        status: CardRequestStatus.PENDING,
        createdAt: new Date().toISOString(),
      };

      const event = EventBuilder.createCardRequestedEvent(data, {
        source: 'card-issuer',
      });

      expect(event.type).toBe(EventTypes.CARD_REQUESTED);
      expect(event.source).toBe('card-issuer');
      expect(event.requestId).toBe(requestId);
      expect(event.correlationId).toBe(requestId);
      expect(event.data).toEqual(data);
      expect(event.id).toBeDefined();
      expect(event.timestamp).toBeDefined();
    });

    it('should use provided causationId', () => {
      const data = {
        requestId: 'test-request-id',
        customer: {
          documentType: 'DNI' as const,
          documentNumber: '12345678',
          fullName: 'John Doe',
          age: 30,
          email: 'john@example.com',
        },
        product: {
          type: 'VISA' as const,
          currency: 'USD' as const,
        },
        forceError: false,
        status: CardRequestStatus.PENDING,
        createdAt: new Date().toISOString(),
      };

      const causationId = 'previous-event-id';
      const event = EventBuilder.createCardRequestedEvent(data, {
        source: 'card-issuer',
        causationId,
      });

      expect(event.causationId).toBe(causationId);
    });
  });

  describe('createCardIssuedEvent', () => {
    it('should create a valid card issued event', () => {
      const requestId = 'test-request-id';
      const data = {
        requestId,
        card: {
          cardId: 'card-id',
          cardNumber: '4111111111111111',
          expirationDate: '12/2029',
          cvv: '123',
        },
        customer: {
          documentType: 'DNI' as const,
          documentNumber: '12345678',
          fullName: 'John Doe',
          age: 30,
          email: 'john@example.com',
        },
        product: {
          type: 'VISA' as const,
          currency: 'PEN' as const,
        },
        issuedAt: new Date().toISOString(),
      };

      const event = EventBuilder.createCardIssuedEvent(data, {
        source: 'card-processor',
        requestId,
      });

      expect(event.type).toBe(EventTypes.CARDS_ISSUED);
      expect(event.source).toBe('card-processor');
      expect(event.requestId).toBe(requestId);
      expect(event.data).toEqual(data);
    });
  });

  describe('createDLQEvent', () => {
    it('should create a valid DLQ event', () => {
      const originalEvent = EventBuilder.createCardRequestedEvent(
        {
          requestId: 'test-request-id',
          customer: {
            documentType: 'DNI' as const,
            documentNumber: '12345678',
            fullName: 'John Doe',
            age: 30,
            email: 'john@example.com',
          },
          product: {
            type: 'VISA' as const,
            currency: 'PEN' as const,
          },
          forceError: true,
          status: CardRequestStatus.PENDING,
          createdAt: new Date().toISOString(),
        },
        { source: 'card-issuer' }
      );

      const dlqData = {
        requestId: originalEvent.requestId,
        reason: 'Max retries exhausted',
        attempts: 3,
        lastError: 'Processing failed',
        failedAt: new Date().toISOString(),
        originalEvent,
      };

      const dlqEvent = EventBuilder.createDLQEvent(dlqData, {
        source: 'card-processor',
      });

      expect(dlqEvent.type).toBe(EventTypes.CARD_REQUESTED_DLQ);
      expect(dlqEvent.requestId).toBe(originalEvent.requestId);
      expect(dlqEvent.causationId).toBe(originalEvent.id);
      expect(dlqEvent.correlationId).toBe(originalEvent.requestId);
      expect(dlqEvent.data).toEqual(dlqData);
    });
  });
});
