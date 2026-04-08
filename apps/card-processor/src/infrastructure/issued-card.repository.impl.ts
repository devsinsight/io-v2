/**
 * PostgreSQL implementation of IssuedCardRepository
 */

import { Database } from './database.js';
import { Logger } from './logger.js';
import {
  IssuedCardRepository,
  IssuedCardEntity,
  CreateIssuedCardData,
  UpdateCardRequestStatusData,
} from '../domain/issued-card.repository.js';
import { DatabaseError } from '@io/shared';

export class PostgresIssuedCardRepository implements IssuedCardRepository {
  constructor(
    private readonly db: Database,
    private readonly logger: Logger
  ) {}

  async create(data: CreateIssuedCardData): Promise<IssuedCardEntity> {
    const query = `
      INSERT INTO issued_cards (
        request_id,
        card_number,
        expiration_date,
        cvv,
        document_type,
        document_number,
        full_name,
        product_type,
        currency
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING 
        id,
        request_id as "requestId",
        card_number as "cardNumber",
        expiration_date as "expirationDate",
        cvv,
        document_type as "documentType",
        document_number as "documentNumber",
        full_name as "fullName",
        product_type as "productType",
        currency,
        issued_at as "issuedAt"
    `;

    const values = [
      data.requestId,
      data.cardNumber,
      data.expirationDate,
      data.cvv,
      data.documentType,
      data.documentNumber,
      data.fullName,
      data.productType,
      data.currency,
    ];

    try {
      const result = await this.db.query<IssuedCardEntity>(query, values);

      if (result.rows.length === 0) {
        throw new DatabaseError('Failed to create issued card: no rows returned');
      }

      this.logger.info(
        { requestId: data.requestId, cardNumber: data.cardNumber.slice(-4) },
        'Issued card created'
      );

      return result.rows[0]!;
    } catch (error: any) {
      // Handle unique violation (idempotency check should prevent this)
      if (error.code === '23505') {
        this.logger.warn(
          { requestId: data.requestId, error: error.message },
          'Duplicate issued card attempted (possible race condition)'
        );
        throw new DatabaseError('Card already issued for this request', error);
      }

      this.logger.error({ error, requestId: data.requestId }, 'Failed to create issued card');
      throw new DatabaseError('Failed to create issued card', error);
    }
  }

  async existsByRequestId(requestId: string): Promise<boolean> {
    const query = `
      SELECT EXISTS(
        SELECT 1 FROM issued_cards
        WHERE request_id = $1
      ) as exists
    `;

    try {
      const result = await this.db.query<{ exists: boolean }>(query, [requestId]);
      return result.rows[0]?.exists || false;
    } catch (error) {
      this.logger.error({ error, requestId }, 'Failed to check issued card existence');
      throw new DatabaseError('Failed to check issued card existence', error);
    }
  }

  async updateRequestStatus(data: UpdateCardRequestStatusData): Promise<void> {
    const query = `
      UPDATE card_requests
      SET 
        status = $1,
        attempts = $2,
        last_error = $3,
        updated_at = NOW()
      WHERE request_id = $4
    `;

    const values = [data.status, data.attempts, data.lastError || null, data.requestId];

    try {
      const result = await this.db.query(query, values);

      if (result.rowCount === 0) {
        this.logger.warn(
          { requestId: data.requestId },
          'Card request not found when updating status'
        );
      } else {
        this.logger.info(
          { requestId: data.requestId, status: data.status, attempts: data.attempts },
          'Card request status updated'
        );
      }
    } catch (error) {
      this.logger.error({ error, requestId: data.requestId }, 'Failed to update request status');
      throw new DatabaseError('Failed to update request status', error);
    }
  }
}
