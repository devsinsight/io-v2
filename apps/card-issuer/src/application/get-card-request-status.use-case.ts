/**
 * Get Card Request Status Use Case
 * Retrieves the current status of a card request
 */

import { CardRequestRepository } from '../domain/card-request.repository';
import { Logger } from '../infrastructure/logger';

export interface GetCardRequestStatusResponse {
  requestId: string;
  status: 'PENDING' | 'PROCESSING' | 'ISSUED' | 'FAILED';
  attempts: number;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class GetCardRequestStatusUseCase {
  constructor(
    private readonly cardRequestRepository: CardRequestRepository,
    private readonly logger: Logger
  ) {}

  async execute(requestId: string): Promise<GetCardRequestStatusResponse | null> {
    this.logger.info({ requestId }, 'Getting card request status');

    const cardRequest = await this.cardRequestRepository.findByRequestId(requestId);

    if (!cardRequest) {
      this.logger.warn({ requestId }, 'Card request not found');
      return null;
    }

    return {
      requestId: cardRequest.requestId,
      status: cardRequest.status,
      attempts: cardRequest.attempts,
      lastError: cardRequest.lastError || undefined,
      createdAt: cardRequest.createdAt,
      updatedAt: cardRequest.updatedAt,
    };
  }
}
