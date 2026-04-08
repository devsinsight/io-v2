/**
 * ID Generator utilities
 * Centralized ID generation for consistency
 */

import { randomUUID } from 'crypto';

/**
 * Generate a unique request ID (UUID v4)
 */
export function generateRequestId(): string {
  return randomUUID();
}

/**
 * Generate a unique event ID (UUID v4)
 */
export function generateEventId(): string {
  return randomUUID();
}

/**
 * Generate a unique card ID (UUID v4)
 */
export function generateCardId(): string {
  return randomUUID();
}

/**
 * Generate a card number (16 digits)
 * Note: In production, this should use a proper card number generation algorithm
 * that follows Luhn algorithm and BIN ranges
 */
export function generateCardNumber(): string {
  // Generate a random 16-digit number starting with 4 (Visa)
  const prefix = '4'; // Visa prefix
  const randomDigits = Math.floor(Math.random() * 10 ** 15)
    .toString()
    .padStart(15, '0');
  return prefix + randomDigits;
}

/**
 * Generate expiration date (MM/YYYY format)
 * Default: 5 years from now
 */
export function generateExpirationDate(yearsFromNow: number = 5): string {
  const now = new Date();
  const expirationYear = now.getFullYear() + yearsFromNow;
  const expirationMonth = (now.getMonth() + 1).toString().padStart(2, '0');
  return `${expirationMonth}/${expirationYear}`;
}

/**
 * Generate CVV (3 or 4 digits)
 */
export function generateCVV(digits: number = 3): string {
  if (digits !== 3 && digits !== 4) {
    throw new Error('CVV must be 3 or 4 digits');
  }
  const max = 10 ** digits;
  return Math.floor(Math.random() * max)
    .toString()
    .padStart(digits, '0');
}
