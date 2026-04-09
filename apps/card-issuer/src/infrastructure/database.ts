/**
 * PostgreSQL database client
 * Connection pool management and query interface
 */

import pg from 'pg';
import { Config } from '../config/config';
import { Logger } from './logger';

const { Pool } = pg;

export class Database {
  private pool: pg.Pool;

  constructor(
    private readonly config: Config,
    private readonly logger: Logger
  ) {
    this.pool = new Pool({
      connectionString: this.config.databaseUrl,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    // Log pool errors
    this.pool.on('error', (err) => {
      logger.error({ err }, 'Unexpected error on idle client');
    });
  }

  /**
   * Execute a query
   */
  async query<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params?: any[]): Promise<pg.QueryResult<T>> {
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

  /**
   * Get a client from the pool for transactions
   */
  async getClient(): Promise<pg.PoolClient> {
    return this.pool.connect();
  }

  /**
   * Check if database is healthy
   */
  async healthCheck(): Promise<boolean> {
    try {
      const result = await this.query('SELECT 1 as health');
      return result.rows.length > 0;
    } catch (error) {
      this.logger.error({ error }, 'Database health check failed');
      return false;
    }
  }

  /**
   * Close all connections
   */
  async close(): Promise<void> {
    await this.pool.end();
    this.logger.info('Database pool closed');
  }
}
