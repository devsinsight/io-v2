/**
 * @io/shared package
 * Shared contracts, validation, and utilities for IO Cards System
 */

// Contracts
export * from './contracts/events.js';
export * from './contracts/dtos.js';

// Validation
export * from './validation/schemas.js';

// Builders
export * from './builders/event-builder.js';

// Errors
export * from './errors/error-types.js';

// Utils
export * from './utils/logger.js';
export * from './utils/id-generator.js';
export * from './utils/serializer.js';
