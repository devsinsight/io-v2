/**
 * Process Card Request Use Case
 * Core business logic for processing card requests with retry
 */

import {
  CardRequestedEvent,
  EventBuilder,
  CardIssuedEventData,
  DLQEventData,
  CardRequestStatus,
  generateCardId,
  generateCardNumber,
  generateExpirationDate,
  generateCVV,
} from '@io/shared';
import { IssuedCardRepository } from '../domain/issued-card.repository.js';
import { KafkaProducerClient } from '../infrastructure/kafka-producer.js';
import { ProcessorSimulator } from '../infrastructure/processor-simulator.js';
import { RetryPolicy } from '../infrastructure/retry-policy.js';
import { Logger } from '../infrastructure/logger.js';
import { Metrics } from '../infrastructure/metrics.js';
import { Config } from '../config/config.js';

export class ProcessCardRequestUseCase {
  constructor(
    private readonly issuedCardRepository: IssuedCardRepository,
    private readonly kafkaProducer: KafkaProducerClient,
    private readonly processorSimulator: ProcessorSimulator,
    private readonly retryPolicy: RetryPolicy,
    private readonly logger: Logger,
    private readonly metrics: Metrics,
    private readonly config: Config
  ) {}

  async execute(event: CardRequestedEvent): Promise<void> {
    const { requestId, forceError } = event.data;

    this.logger.info(
      {
        requestId,
        eventId: event.id,
        forceError,
      },
      'Processing card request'
    );

    // Check idempotency: if card already issued, skip processing
    const alreadyIssued = await this.issuedCardRepository.existsByRequestId(requestId);
    if (alreadyIssued) {
      this.logger.info({ requestId }, 'Card already issued, skipping (idempotent)');
      this.metrics.kafkaConsumerMessagesTotal.inc({
        topic: this.config.kafkaTopicCardRequested,
        status: 'duplicate',
      });
      return;
    }

    // Execute processing with retry logic
    const retryResult = await this.retryPolicy.execute(
      () => this.processorSimulator.process(requestId, forceError),
      { requestId, operation: 'Card processing' }
    );

    // Update metrics
    for (let i = 1; i <= retryResult.attempts; i++) {
      this.metrics.cardProcessingAttemptsTotal.inc({ attempt: i.toString() });
      if (i > 1) {
        this.metrics.retryScheduledTotal.inc({ attempt: i.toString() });
      }
    }

    if (retryResult.success && retryResult.result) {
      // Success: Issue card
      await this.handleSuccess(event, retryResult.attempts);
    } else {
      // Failure: Send to DLQ
      await this.handleFailure(event, retryResult.attempts, retryResult.lastError);
    }
  }

  /**
   * Handle successful processing
   */
  private async handleSuccess(event: CardRequestedEvent, attempts: number): Promise<void> {
    const { requestId, customer, product } = event.data;

    this.logger.info({ requestId, attempts }, 'Card processing succeeded, issuing card');

    // Generate card data
    const cardData = {
      cardId: generateCardId(),
      cardNumber: generateCardNumber(),
      expirationDate: generateExpirationDate(5),
      cvv: generateCVV(3),
    };

    // Persist issued card and update request status
    // Note: In production, this should be in a database transaction
    // For now, we rely on idempotency checks and eventual consistency
    try {
      // Create issued card
      await this.issuedCardRepository.create({
        requestId,
        cardNumber: cardData.cardNumber,
        expirationDate: cardData.expirationDate,
        cvv: cardData.cvv,
        documentType: customer.documentType,
        documentNumber: customer.documentNumber,
        fullName: customer.fullName,
        productType: product.type,
        currency: product.currency,
      });

      // Update card request status to ISSUED
      await this.issuedCardRepository.updateRequestStatus({
        requestId,
        status: CardRequestStatus.ISSUED,
        attempts,
      });
    } catch (error) {
      this.logger.error({ error, requestId }, 'Failed to persist issued card');
      throw error;
    }

    // Publish card issued event
    const eventData: CardIssuedEventData = {
      requestId,
      card: cardData,
      customer,
      product,
      issuedAt: new Date().toISOString(),
    };

    const issuedEvent = EventBuilder.createCardIssuedEvent(eventData, {
      source: 'card-processor',
      requestId,
      causationId: event.id,
      correlationId: event.correlationId || requestId,
    });

    await this.kafkaProducer.publishCardIssuedEvent(issuedEvent);

    // Update metrics
    this.metrics.cardProcessingSuccessTotal.inc();
    this.metrics.cardsIssuedTotal.inc({ currency: product.currency });
    this.metrics.kafkaConsumerMessagesTotal.inc({
      topic: this.config.kafkaTopicCardRequested,
      status: 'success',
    });

    this.logger.info(
      {
        requestId,
        cardId: cardData.cardId,
        attempts,
      },
      'Card issued successfully'
    );
  }

  /**
   * Handle failed processing (send to DLQ)
   */
  private async handleFailure(
    event: CardRequestedEvent,
    attempts: number,
    lastError?: Error
  ): Promise<void> {
    const { requestId } = event.data;

    this.logger.error(
      {
        requestId,
        attempts,
        error: lastError?.message,
      },
      'Card processing failed after all retries, sending to DLQ'
    );

    // Update request status to FAILED
    await this.issuedCardRepository.updateRequestStatus({
      requestId,
      status: CardRequestStatus.FAILED,
      attempts,
      lastError: lastError?.message || 'Unknown error',
    });

    // Publish DLQ event
    const dlqData: DLQEventData = {
      requestId,
      reason: 'Max retries exhausted',
      attempts,
      lastError: lastError?.message || 'Unknown error',
      failedAt: new Date().toISOString(),
      originalEvent: event,
    };

    const dlqEvent = EventBuilder.createDLQEvent(dlqData, {
      source: 'card-processor',
    });

    await this.kafkaProducer.publishDLQEvent(dlqEvent);

    // Update metrics
    this.metrics.cardProcessingFailureTotal.inc({ reason: 'max_retries_exhausted' });
    this.metrics.dlqPublishedTotal.inc();
    this.metrics.kafkaConsumerMessagesTotal.inc({
      topic: this.config.kafkaTopicCardRequested,
      status: 'failed',
    });

    this.logger.info({ requestId, attempts }, 'Request sent to DLQ');
  }
}
