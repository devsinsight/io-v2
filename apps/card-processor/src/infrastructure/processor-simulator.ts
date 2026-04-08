/**
 * Processor Simulator
 * Simulates external workload with configurable success/failure behavior
 */

import { ProcessorConfig } from '../config/config.js';
import { Logger } from './logger.js';
import { CardProcessingError } from '@io/shared';

export interface ProcessingResult {
  success: boolean;
  duration: number;
  error?: string;
}

export class ProcessorSimulator {
  constructor(
    private readonly config: ProcessorConfig,
    private readonly logger: Logger
  ) {}

  /**
   * Simulate card processing with latency and random success/failure
   */
  async process(requestId: string, forceError: boolean): Promise<ProcessingResult> {
    const start = Date.now();

    // Simulate latency (200-500ms)
    const latency = this.getRandomLatency();
    await this.sleep(latency);

    // Determine success or failure
    const success = this.shouldSucceed(forceError);
    const duration = Date.now() - start;

    if (success) {
      this.logger.info({ requestId, duration }, 'Card processing succeeded');
      return { success: true, duration };
    } else {
      const error = 'Simulated processing failure';
      this.logger.warn({ requestId, duration, error }, 'Card processing failed');
      return { success: false, duration, error };
    }
  }

  /**
   * Get random latency between min and max
   */
  private getRandomLatency(): number {
    const min = this.config.minLatencyMs;
    const max = this.config.maxLatencyMs;
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Determine if processing should succeed
   */
  private shouldSucceed(forceError: boolean): boolean {
    // If deterministic mode, always succeed (unless forceError)
    if (this.config.deterministic) {
      return !forceError;
    }

    // If forceError flag is set, always fail
    if (forceError) {
      return false;
    }

    // Random success based on configured success rate
    return Math.random() < this.config.successRate;
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
