/**
 * End-to-End Tests - Card Issuance Flow
 * Tests the complete flow from request to card issuance
 */

import axios, { AxiosError } from 'axios';
import { Client as PgClient } from 'pg';

const CARD_ISSUER_URL = process.env.CARD_ISSUER_URL || 'http://localhost:3000';
const CARD_PROCESSOR_URL = process.env.CARD_PROCESSOR_URL || 'http://localhost:3001';
const DB_HOST = process.env.POSTGRES_HOST || 'localhost';
const DB_PORT = parseInt(process.env.POSTGRES_PORT || '5432');
const DB_NAME = process.env.POSTGRES_DB || 'io_cards';
const DB_USER = process.env.POSTGRES_USER || 'iouser';
const DB_PASSWORD = process.env.POSTGRES_PASSWORD || 'iopassword';

describe('E2E: Card Issuance Flow', () => {
  let dbClient: PgClient;

  beforeAll(async () => {
    // Setup database connection
    dbClient = new PgClient({
      host: DB_HOST,
      port: DB_PORT,
      database: DB_NAME,
      user: DB_USER,
      password: DB_PASSWORD,
    });
    await dbClient.connect();
  });

  afterAll(async () => {
    await dbClient.end();
    // Wait for all HTTP connections to close
    await new Promise(resolve => setTimeout(resolve, 500));
  });

  describe('Health Checks', () => {
    it('should have card-issuer healthy', async () => {
      const response = await axios.get(`${CARD_ISSUER_URL}/health`);
      expect(response.status).toBe(200);
      expect(response.data).toEqual({ status: 'ok' });
    });

    it('should have card-processor healthy', async () => {
      const response = await axios.get(`${CARD_PROCESSOR_URL}/health`);
      expect(response.status).toBe(200);
      expect(response.data).toEqual({ status: 'ok' });
    });

    it('should have card-issuer ready', async () => {
      const response = await axios.get(`${CARD_ISSUER_URL}/ready`);
      expect(response.status).toBe(200);
      expect(response.data.status).toBe('ready');
      expect(response.data.checks.postgres).toBe('ok');
      expect(response.data.checks.kafka).toBe('ok');
    });

    it('should have card-processor ready', async () => {
      const response = await axios.get(`${CARD_PROCESSOR_URL}/ready`);
      expect(response.status).toBe(200);
      expect(response.data.status).toBe('ready');
      expect(response.data.checks.postgres).toBe('ok');
      // Card processor doesn't expose kafka check
    });
  });

  describe('Card Request Creation', () => {
    const uniqueDocNumber = String(Date.now()).slice(-8);

    it('should create a new card request', async () => {
      const payload = {
        customer: {
          fullName: 'E2E Test User',
          email: 'e2e@test.com',
          documentType: 'DNI',
          documentNumber: uniqueDocNumber,
          age: 30,
        },
        product: {
          type: 'VISA',
          currency: 'PEN',
        },
      };

      const response = await axios.post(`${CARD_ISSUER_URL}/cards/issue`, payload);

      expect(response.status).toBe(202);
      expect(response.data).toHaveProperty('requestId');
      expect(response.data).toHaveProperty('status', 'PENDING');
      expect(response.data).toHaveProperty('message');
    });

    it('should reject duplicate card request', async () => {
      const payload = {
        customer: {
          fullName: 'E2E Test User',
          email: 'e2e@test.com',
          documentType: 'DNI',
          documentNumber: uniqueDocNumber,
          age: 30,
        },
        product: {
          type: 'VISA',
          currency: 'USD',
        },
      };

      try {
        await axios.post(`${CARD_ISSUER_URL}/cards/issue`, payload);
        fail('Should have thrown 409 error');
      } catch (error) {
        const axiosError = error as AxiosError;
        expect(axiosError.response?.status).toBe(409);
        expect(axiosError.response?.data).toHaveProperty('message', 'Customer already has a card request');
      }
    });

    it('should store card request in database', async () => {
      const result = await dbClient.query(
        'SELECT * FROM card_requests WHERE document_number = $1',
        [uniqueDocNumber]
      );

      expect(result.rows.length).toBe(1);
      const request = result.rows[0];
      expect(request.document_type).toBe('DNI');
      expect(request.full_name).toBe('E2E Test User');
      expect(request.status).toBe('PENDING');
    });
  });

  describe('Card Processing and Issuance', () => {
    it('should create card request and store in pending state', async () => {
      const testDocNumber = String(Date.now()).slice(-8);
      const payload = {
        customer: {
          fullName: 'Processing Test User',
          email: 'processing@test.com',
          documentType: 'DNI',
          documentNumber: testDocNumber,
          age: 35,
        },
        product: {
          type: 'VISA',
          currency: 'USD',
        },
      };

      const response = await axios.post(`${CARD_ISSUER_URL}/cards/issue`, payload);
      expect(response.status).toBe(202);
      expect(response.data.requestId).toBeTruthy();

      // Verify it's stored in database with PENDING status
      const result = await dbClient.query(
        'SELECT * FROM card_requests WHERE request_id = $1',
        [response.data.requestId]
      );

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].status).toBe('PENDING');
      expect(result.rows[0].document_number).toBe(testDocNumber);
    });
  });

  describe('Validation Errors', () => {
    it('should reject invalid age (too young)', async () => {
      const payload = {
        customer: {
          fullName: 'Young User',
          email: 'young@test.com',
          documentType: 'DNI',
          documentNumber: String(10000000 + Math.floor(Math.random() * 90000000)),
          age: 17, // Below minimum
        },
        product: {
          type: 'VISA',
          currency: 'PEN',
        },
      };

      try {
        await axios.post(`${CARD_ISSUER_URL}/cards/issue`, payload);
        fail('Should have thrown 400 error');
      } catch (error) {
        const axiosError = error as AxiosError;
        expect(axiosError.response?.status).toBe(400);
      }
    });

    it('should reject invalid age (too old)', async () => {
      const payload = {
        customer: {
          fullName: 'Old User',
          email: 'old@test.com',
          documentType: 'DNI',
          documentNumber: String(20000000 + Math.floor(Math.random() * 80000000)),
          age: 101, // Above maximum
        },
        product: {
          type: 'VISA',
          currency: 'PEN',
        },
      };

      try {
        await axios.post(`${CARD_ISSUER_URL}/cards/issue`, payload);
        fail('Should have thrown 400 error');
      } catch (error) {
        const axiosError = error as AxiosError;
        expect(axiosError.response?.status).toBe(400);
      }
    });

    it('should reject invalid email format', async () => {
      const payload = {
        customer: {
          fullName: 'Invalid Email User',
          email: 'not-an-email',
          documentType: 'DNI',
          documentNumber: String(30000000 + Math.floor(Math.random() * 70000000)),
          age: 30,
        },
        product: {
          type: 'VISA',
          currency: 'PEN',
        },
      };

      try {
        await axios.post(`${CARD_ISSUER_URL}/cards/issue`, payload);
        fail('Should have thrown 400 error');
      } catch (error) {
        const axiosError = error as AxiosError;
        expect(axiosError.response?.status).toBe(400);
      }
    });

    it('should reject invalid currency', async () => {
      const payload = {
        customer: {
          fullName: 'Invalid Currency User',
          email: 'currency@test.com',
          documentType: 'DNI',
          documentNumber: String(40000000 + Math.floor(Math.random() * 60000000)),
          age: 30,
        },
        product: {
          type: 'VISA',
          currency: 'EUR', // Not supported
        },
      };

      try {
        await axios.post(`${CARD_ISSUER_URL}/cards/issue`, payload);
        fail('Should have thrown 400 error');
      } catch (error) {
        const axiosError = error as AxiosError;
        expect(axiosError.response?.status).toBe(400);
      }
    });
  });

  describe('Metrics Endpoints', () => {
    it('should expose Prometheus metrics for card-issuer', async () => {
      const response = await axios.get(`${CARD_ISSUER_URL}/metrics`);
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/plain');
      expect(response.data).toContain('http_requests_total');
      expect(response.data).toContain('card_requests_created_total');
      expect(response.data).toContain('card_requests_duplicate_total');
    });

    it('should expose Prometheus metrics for card-processor', async () => {
      const response = await axios.get(`${CARD_PROCESSOR_URL}/metrics`);
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/plain');
      expect(response.data).toContain('cards_issued_total');
      expect(response.data).toContain('card_processing_success_total');
      expect(response.data).toContain('kafka_consumer_messages_total');
    });
  });

  describe('Error Handling', () => {
    it('should accept forceError flag in payload', async () => {
      const errorDocNumber = String(50000000 + Math.floor(Math.random() * 50000000));
      const payload = {
        customer: {
          fullName: 'Error Test User',
          email: 'error@test.com',
          documentType: 'DNI',
          documentNumber: errorDocNumber,
          age: 30,
        },
        product: {
          type: 'VISA',
          currency: 'PEN',
        },
        forceError: true,
      };

      const response = await axios.post(`${CARD_ISSUER_URL}/cards/issue`, payload);
      expect(response.status).toBe(202);
      expect(response.data.requestId).toBeTruthy();
      // Note: Actual DLQ behavior is tested in integration tests
    });
  });

  describe('Concurrent Requests', () => {
    it('should handle concurrent requests without conflicts', async () => {
      const promises = [];

      for (let i = 0; i < 10; i++) {
        const payload = {
          customer: {
            fullName: `Concurrent User ${i}`,
            email: `concurrent${i}@test.com`,
            documentType: 'DNI',
            documentNumber: String(60000000 + Math.floor(Math.random() * 40000000)),
            age: 25 + i,
          },
          product: {
            type: 'VISA',
            currency: i % 3 === 0 ? 'USD' : 'PEN',
          },
        };

        promises.push(axios.post(`${CARD_ISSUER_URL}/cards/issue`, payload));
      }

      const results = await Promise.all(promises);

      results.forEach((response) => {
        expect(response.status).toBe(202);
        expect(response.data).toHaveProperty('requestId');
      });
    });
  });
});
