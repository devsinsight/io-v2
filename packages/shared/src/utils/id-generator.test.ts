/**
 * ID Generator tests
 */

import { describe, it, expect } from '@jest/globals';
import {
  generateRequestId,
  generateCardId,
  generateCardNumber,
  generateExpirationDate,
  generateCVV,
} from './id-generator';

describe('ID Generator', () => {
  describe('generateRequestId', () => {
    it('should generate a valid UUID', () => {
      const id = generateRequestId();
      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      expect(id).toMatch(uuidRegex);
    });

    it('should generate unique IDs', () => {
      const id1 = generateRequestId();
      const id2 = generateRequestId();
      expect(id1).not.toBe(id2);
    });
  });

  describe('generateCardNumber', () => {
    it('should generate a 16-digit card number', () => {
      const cardNumber = generateCardNumber();
      expect(cardNumber).toHaveLength(16);
      expect(cardNumber).toMatch(/^\d{16}$/);
    });

    it('should start with 4 (Visa)', () => {
      const cardNumber = generateCardNumber();
      expect(cardNumber[0]).toBe('4');
    });

    it('should generate unique card numbers', () => {
      const card1 = generateCardNumber();
      const card2 = generateCardNumber();
      expect(card1).not.toBe(card2);
    });
  });

  describe('generateExpirationDate', () => {
    it('should generate expiration date in MM/YYYY format', () => {
      const expDate = generateExpirationDate();
      expect(expDate).toMatch(/^\d{2}\/\d{4}$/);
    });

    it('should generate date 5 years in the future by default', () => {
      const expDate = generateExpirationDate();
      const [, year] = expDate.split('/');
      const currentYear = new Date().getFullYear();
      expect(parseInt(year, 10)).toBe(currentYear + 5);
    });

    it('should allow custom years from now', () => {
      const expDate = generateExpirationDate(3);
      const [, year] = expDate.split('/');
      const currentYear = new Date().getFullYear();
      expect(parseInt(year, 10)).toBe(currentYear + 3);
    });
  });

  describe('generateCVV', () => {
    it('should generate a 3-digit CVV by default', () => {
      const cvv = generateCVV();
      expect(cvv).toHaveLength(3);
      expect(cvv).toMatch(/^\d{3}$/);
    });

    it('should generate a 4-digit CVV when specified', () => {
      const cvv = generateCVV(4);
      expect(cvv).toHaveLength(4);
      expect(cvv).toMatch(/^\d{4}$/);
    });

    it('should throw error for invalid digit count', () => {
      expect(() => generateCVV(2)).toThrow('CVV must be 3 or 4 digits');
      expect(() => generateCVV(5)).toThrow('CVV must be 3 or 4 digits');
    });

    it('should pad with zeros if needed', () => {
      // Generate multiple CVVs to check padding
      const cvvs = Array.from({ length: 20 }, () => generateCVV());
      cvvs.forEach((cvv) => {
        expect(cvv).toHaveLength(3);
      });
    });
  });
});
