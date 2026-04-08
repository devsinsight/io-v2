/**
 * Payload Generator for Load Testing
 * Generates realistic card request payloads with controlled randomness
 */

import { randomIntBetween, randomItem, randomSeed } from 'k6';

// Set seed for reproducibility (can be overridden by K6_SEED env var)
const SEED = __ENV.K6_SEED || 12345;
randomSeed(SEED);

// DNI generation: 8 random digits
export function generateDNI() {
  return String(10000000 + randomIntBetween(0, 89999999)).padStart(8, '0');
}

// Names pool for realistic data
const FIRST_NAMES = [
  'Juan', 'María', 'Carlos', 'Ana', 'Luis', 'Carmen', 'José', 'Rosa',
  'Pedro', 'Isabel', 'Miguel', 'Laura', 'Jorge', 'Elena', 'Roberto', 'Patricia'
];

const LAST_NAMES = [
  'García', 'Rodríguez', 'Martínez', 'Hernández', 'López', 'González',
  'Pérez', 'Sánchez', 'Ramírez', 'Torres', 'Flores', 'Rivera', 'Gómez', 'Díaz'
];

export function generateFullName() {
  const firstName = randomItem(FIRST_NAMES);
  const lastName = randomItem(LAST_NAMES);
  return `${firstName} ${lastName}`;
}

// Email generation based on name and DNI
export function generateEmail(fullName, dni) {
  const namePart = fullName.toLowerCase().replace(/\s+/g, '.');
  return `${namePart}.${dni}@example.com`;
}

// Age between 18 and 70
export function generateAge() {
  return randomIntBetween(18, 70);
}

// Currency: 70% PEN, 30% USD
export function generateCurrency() {
  return Math.random() < 0.7 ? 'PEN' : 'USD';
}

/**
 * Generate a complete card request payload
 * @param {Object} options
 * @param {boolean} options.forceError - Force error flag (default: 10% probability)
 * @param {boolean} options.useDuplicateDNI - Use a DNI that might be duplicate (default: 5% probability)
 * @param {string} options.existingDNI - Specific DNI to use for duplicate testing
 * @returns {Object} Card request payload
 */
export function generateCardRequestPayload(options = {}) {
  const {
    forceError = Math.random() < 0.1, // 10% probability
    useDuplicateDNI = Math.random() < 0.05, // 5% probability
    existingDNI = null
  } = options;

  let dni;
  if (existingDNI) {
    dni = existingDNI;
  } else if (useDuplicateDNI) {
    // Use a known DNI for duplicate testing
    dni = '12345678';
  } else {
    dni = generateDNI();
  }

  const fullName = generateFullName();
  const email = generateEmail(fullName, dni);
  const age = generateAge();
  const currency = generateCurrency();

  return {
    customer: {
      documentType: 'DNI',
      documentNumber: dni,
      fullName: fullName,
      age: age,
      email: email
    },
    product: {
      type: 'VISA',
      currency: currency
    },
    forceError: forceError
  };
}

/**
 * Generate a batch of payloads
 * @param {number} count - Number of payloads to generate
 * @param {Object} options - Options for payload generation
 * @returns {Array} Array of payloads
 */
export function generateBatch(count, options = {}) {
  const payloads = [];
  for (let i = 0; i < count; i++) {
    payloads.push(generateCardRequestPayload(options));
  }
  return payloads;
}

/**
 * Payload statistics for reporting
 */
export function getPayloadStats(payloads) {
  const stats = {
    total: payloads.length,
    withForceError: 0,
    duplicates: 0,
    currencies: { PEN: 0, USD: 0 }
  };

  const seenDNIs = new Set();

  payloads.forEach(payload => {
    if (payload.forceError) {
      stats.withForceError++;
    }

    if (seenDNIs.has(payload.customer.documentNumber)) {
      stats.duplicates++;
    } else {
      seenDNIs.add(payload.customer.documentNumber);
    }

    stats.currencies[payload.product.currency]++;
  });

  return stats;
}
