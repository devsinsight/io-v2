/**
 * PostgreSQL database client
 * Shared with card-issuer (could be extracted to shared package in future)
 */

import pg from 'pg';
import { Config } from '../config/config';
import { Logger } from './logger';

const { Pool } = pg;

export class Database {
  private pool: pg.Pool;

  constructor(
    config: Config,
    private readonly logger: Logger
  ) {
    this.pool = new Pool({
      connectionString: config.databaseUrl,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    this.pool.on('error', (err) => {
      logger.error({ err }, 'Unexpected error on idle client');
    });
  }

  async query<T extends pg.QueryResultRow = any>(text: string, params?: any[]): Promise<pg.QueryResult<T>> {
    const start = Date.now();
    try {
      const result = await this.pool.query<T>(text, params);
      const duration = Date.now() - start;
      this.logger.debug({ query: text, duration, rows: result.rowCount }, 'Query executed');
      return result;
    } catch (error) {
      const duration = Date.now() - start;
      this.logger.error({ query: text, duration, error }, 'Query failed');
      throw error;
    }
  }

  async getClient(): Promise<pg.PoolClient> {
    return this.pool.connect();
  }

  async healthCheck(): Promise<boolean> {
    try {
      const result = await this.query('SELECT 1 as health');
      return result.rows.length > 0;
    } catch (error) {
      this.logger.error({ error }, 'Database health check failed');
      return false;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
    this.logger.info('Database pool closed');
  }
}
