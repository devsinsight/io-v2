/**
 * Logger setup using Pino
 * Structured logging for observability
 */

import pino from 'pino';
import { Config } from '../config/config.js';

export function createLogger(config: Config) {
  return pino({
    level: config.logLevel,
    transport: config.logPretty
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        }
      : undefined,
    base: {
      service: 'card-issuer',
      environment: config.nodeEnv,
    },
    serializers: {
      req: pino.stdSerializers.req,
      res: pino.stdSerializers.res,
      err: pino.stdSerializers.err,
    },
  });
}

export type Logger = ReturnType<typeof createLogger>;
