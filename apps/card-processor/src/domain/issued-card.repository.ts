/**
 * Issued Card Repository Interface
 */

import { CardRequestStatus } from '@io/shared';

export interface IssuedCardEntity {
  id: string;
  requestId: string;
  cardNumber: string;
  expirationDate: string;
  cvv: string;
  documentType: string;
  documentNumber: string;
  fullName: string;
  productType: string;
  currency: string;
  issuedAt: Date;
}

export interface CreateIssuedCardData {
  requestId: string;
  cardNumber: string;
  expirationDate: string;
  cvv: string;
  documentType: string;
  documentNumber: string;
  fullName: string;
  productType: string;
  currency: string;
}

export interface UpdateCardRequestStatusData {
  requestId: string;
  status: CardRequestStatus;
  attempts: number;
  lastError?: string;
}

export interface IssuedCardRepository {
  /**
   * Create an issued card
   */
  create(data: CreateIssuedCardData): Promise<IssuedCardEntity>;

  /**
   * Check if card already exists for request (idempotency check)
   */
  existsByRequestId(requestId: string): Promise<boolean>;

  /**
   * Update card request status
   */
  updateRequestStatus(data: UpdateCardRequestStatusData): Promise<void>;
}
