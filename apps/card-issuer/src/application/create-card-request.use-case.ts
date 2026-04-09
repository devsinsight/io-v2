/**
 * Create Card Request Use Case
 * Business logic for creating a new card request
 */

import {
  CreateCardRequestDTO,
  CreateCardResponseDTO,
  EventBuilder,
  CardRequestedEventData,
  generateRequestId,
  CardRequestStatus,
  DuplicateCustomerError,
} from '@io/shared';
import { CardRequestRepository } from '../domain/card-request.repository';
import { KafkaProducerClient } from '../infrastructure/kafka-producer';
import { Logger } from '../infrastructure/logger';
import { Metrics } from '../infrastructure/metrics';

export class CreateCardRequestUseCase {
  constructor(
    private readonly cardRequestRepository: CardRequestRepository,
    private readonly kafkaProducer: KafkaProducerClient,
    private readonly logger: Logger,
    private readonly metrics: Metrics
  ) {}

  async execute(dto: CreateCardRequestDTO): Promise<CreateCardResponseDTO> {
    const requestId = generateRequestId();

    this.logger.info(
      {
        requestId,
        documentNumber: dto.customer.documentNumber,
        currency: dto.product.currency,
      },
      'Creating card request'
    );

    try {
      // 1. Create card request in database (enforces uniqueness)
      const cardRequest = await this.cardRequestRepository.create({
        requestId,
        documentType: dto.customer.documentType,
        documentNumber: dto.customer.documentNumber,
        fullName: dto.customer.fullName,
        age: dto.customer.age,
        email: dto.customer.email,
        productType: dto.product.type,
        currency: dto.product.currency,
      });

      // 2. Build and publish event to Kafka
      const eventData: CardRequestedEventData = {
        requestId,
        customer: dto.customer,
        product: dto.product,
        forceError: dto.forceError,
        status: CardRequestStatus.PENDING,
        createdAt: cardRequest.createdAt.toISOString(),
      };

      const event = EventBuilder.createCardRequestedEvent(eventData, {
        source: 'card-issuer',
      });

      const kafkaStart = Date.now();
      await this.kafkaProducer.publishCardRequestedEvent(event);
      const kafkaDuration = (Date.now() - kafkaStart) / 1000;

      // Update metrics
      this.metrics.cardRequestsCreatedTotal.inc({ currency: dto.product.currency });
      this.metrics.kafkaProducerSendTotal.inc({ topic: 'io.card.requested.v1', status: 'success' });
      this.metrics.kafkaProducerSendDuration.observe({ topic: 'io.card.requested.v1' }, kafkaDuration);

      this.logger.info(
        {
          requestId,
          eventId: event.id,
          documentNumber: dto.customer.documentNumber,
        },
        'Card request created and event published'
      );

      return {
        requestId,
        status: CardRequestStatus.PENDING,
        message: 'Card request received and is being processed',
      };
    } catch (error) {
      // Track duplicate requests in metrics
      if (error instanceof DuplicateCustomerError) {
        this.metrics.cardRequestsDuplicateTotal.inc();
      }

      this.logger.error(
        {
          error,
          requestId,
          documentNumber: dto.customer.documentNumber,
        },
        'Failed to create card request'
      );
      throw error;
    }
  }
}
