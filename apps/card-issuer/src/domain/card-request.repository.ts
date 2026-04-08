/**
 * Card Request Repository Interface
 * Domain repository for card request persistence
 */

import { CardRequestStatus } from '@io/shared';

export interface CardRequestEntity {
  id: string;
  requestId: string;
  documentType: string;
  documentNumber: string;
  fullName: string;
  age: number;
  email: string;
  productType: string;
  currency: string;
  status: CardRequestStatus;
  attempts: number;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCardRequestData {
  requestId: string;
  documentType: string;
  documentNumber: string;
  fullName: string;
  age: number;
  email: string;
  productType: string;
  currency: string;
}

export interface CardRequestRepository {
  /**
   * Create a new card request
   * @throws DuplicateCustomerError if customer already has a card
   */
  create(data: CreateCardRequestData): Promise<CardRequestEntity>;

  /**
   * Find card request by request ID
   */
  findByRequestId(requestId: string): Promise<CardRequestEntity | null>;

  /**
   * Check if customer already has a card request
   */
  existsByCustomer(documentType: string, documentNumber: string): Promise<boolean>;
}
