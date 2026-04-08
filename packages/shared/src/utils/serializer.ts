/**
 * Serialization utilities
 * Safe JSON serialization/deserialization with error handling
 */

import { ZodSchema } from 'zod';

/**
 * Serialize object to JSON string
 */
export function serialize<T>(data: T): string {
  try {
    return JSON.stringify(data);
  } catch (error) {
    throw new Error(`Failed to serialize data: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Deserialize JSON string to object
 */
export function deserialize<T>(jsonString: string): T {
  try {
    return JSON.parse(jsonString) as T;
  } catch (error) {
    throw new Error(`Failed to deserialize JSON: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Deserialize and validate JSON string using Zod schema
 */
export function deserializeAndValidate<T>(
  jsonString: string,
  schema: ZodSchema<T>
): { success: true; data: T } | { success: false; error: string } {
  try {
    const parsed = JSON.parse(jsonString);
    const result = schema.safeParse(parsed);
    
    if (result.success) {
      return { success: true, data: result.data };
    } else {
      return {
        success: false,
        error: result.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', '),
      };
    }
  } catch (error) {
    return {
      success: false,
      error: `JSON parse error: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

/**
 * Safe JSON parse with fallback
 */
export function safeJsonParse<T>(jsonString: string, fallback: T): T {
  try {
    return JSON.parse(jsonString) as T;
  } catch {
    return fallback;
  }
}
