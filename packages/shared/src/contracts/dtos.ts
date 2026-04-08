/**
 * Data Transfer Objects (DTOs)
 * Pure data structures for API requests and responses
 */

import { Customer, Product } from './events.js';

/**
 * Request DTO for POST /cards/issue
 */
export interface CreateCardRequestDTO {
  customer: Customer;
  product: Product;
  forceError: boolean;
}

/**
 * Response DTO for POST /cards/issue
 */
export interface CreateCardResponseDTO {
  requestId: string;
  status: 'PENDING';
  message: string;
}

/**
 * Health check response
 */
export interface HealthCheckResponseDTO {
  status: 'ok' | 'degraded' | 'error';
  timestamp?: string;
}

/**
 * Readiness check response
 */
export interface ReadinessCheckResponseDTO {
  status: 'ready' | 'not ready';
  checks: Record<string, CheckResult>;
  timestamp?: string;
}

/**
 * Individual check result
 */
export interface CheckResult {
  status: 'ok' | 'error';
  message?: string;
  latency?: number;
}

/**
 * Error response DTO
 */
export interface ErrorResponseDTO {
  statusCode: number;
  error: string;
  message: string;
  requestId?: string;
  timestamp?: string;
}
