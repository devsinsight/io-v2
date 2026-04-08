/**
 * PostgreSQL implementation of CardRequestRepository
 */

import { Database } from './database.js';
import { Logger } from './logger.js';
import {
  CardRequestRepository,
  CardRequestEntity,
  CreateCardRequestData,
} from '../domain/card-request.repository.js';
import { DuplicateCustomerError, DatabaseError, CardRequestStatus } from '@io/shared';

export class PostgresCardRequestRepository implements CardRequestRepository {
  constructor(
    private readonly db: Database,
    private readonly logger: Logger
  ) {}

  async create(data: CreateCardRequestData): Promise<CardRequestEntity> {
    const query = `
      INSERT INTO card_requests (
        request_id,
        document_type,
        document_number,
        full_name,
        age,
        email,
        product_type,
        currency,
        status,
        attempts
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING 
        id,
        request_id as "requestId",
        document_type as "documentType",
        document_number as "documentNumber",
        full_name as "fullName",
        age,
        email,
        product_type as "productType",
        currency,
        status,
        attempts,
        last_error as "lastError",
        created_at as "createdAt",
        updated_at as "updatedAt"
    `;

    const values = [
      data.requestId,
      data.documentType,
      data.documentNumber,
      data.fullName,
      data.age,
      data.email,
      data.productType,
      data.currency,
      CardRequestStatus.PENDING,
      0,
    ];

    try {
      const result = await this.db.query<CardRequestEntity>(query, values);
      
      if (result.rows.length === 0) {
        throw new DatabaseError('Failed to create card request: no rows returned');
      }

      this.logger.info(
        { requestId: data.requestId, documentNumber: data.documentNumber },
        'Card request created'
      );

      return result.rows[0]!;
    } catch (error: any) {
      // PostgreSQL unique violation error code
      if (error.code === '23505') {
        this.logger.warn(
          { documentNumber: data.documentNumber, error: error.message },
          'Duplicate card request attempted'
        );
        throw new DuplicateCustomerError(
          'Customer already has a card request',
          { documentNumber: data.documentNumber }
        );
      }

      this.logger.error({ error, requestId: data.requestId }, 'Failed to create card request');
      throw new DatabaseError('Failed to create card request', error);
    }
  }

  async findByRequestId(requestId: string): Promise<CardRequestEntity | null> {
    const query = `
      SELECT 
        id,
        request_id as "requestId",
        document_type as "documentType",
        document_number as "documentNumber",
        full_name as "fullName",
        age,
        email,
        product_type as "productType",
        currency,
        status,
        attempts,
        last_error as "lastError",
        created_at as "createdAt",
        updated_at as "updatedAt"
      FROM card_requests
      WHERE request_id = $1
    `;

    try {
      const result = await this.db.query<CardRequestEntity>(query, [requestId]);
      return result.rows[0] || null;
    } catch (error) {
      this.logger.error({ error, requestId }, 'Failed to find card request');
      throw new DatabaseError('Failed to find card request', error);
    }
  }

  async existsByCustomer(documentType: string, documentNumber: string): Promise<boolean> {
    const query = `
      SELECT EXISTS(
        SELECT 1 FROM card_requests
        WHERE document_type = $1 AND document_number = $2
      ) as exists
    `;

    try {
      const result = await this.db.query<{ exists: boolean }>(query, [documentType, documentNumber]);
      return result.rows[0]?.exists || false;
    } catch (error) {
      this.logger.error({ error, documentNumber }, 'Failed to check customer existence');
      throw new DatabaseError('Failed to check customer existence', error);
    }
  }
}
