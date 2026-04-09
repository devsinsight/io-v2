/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/apps', '<rootDir>/packages'],
  
  // Module resolution
  moduleNameMapper: {
    '^@io/shared$': '<rootDir>/packages/shared/src/index.ts',
  },
  
  // Transform configuration
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: {
          module: 'CommonJS',
          target: 'ES2022',
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
          resolveJsonModule: true,
        },
      },
    ],
  },
  
  // Projects configuration
  projects: [
    {
      displayName: 'unit',
      preset: 'ts-jest',
      testEnvironment: 'node',
      roots: ['<rootDir>/apps', '<rootDir>/packages'],
      testMatch: ['**/__tests__/**/*.test.ts', '**/?(*.)+(spec|test).ts'],
      testPathIgnorePatterns: ['/node_modules/', '/dist/', '.integration.test.ts', '.e2e.test.ts'],
      moduleNameMapper: {
        '^@io/shared$': '<rootDir>/packages/shared/src/index.ts',
      },
      transform: {
        '^.+\\.ts$': [
          'ts-jest',
          {
            tsconfig: {
              module: 'CommonJS',
              target: 'ES2022',
              esModuleInterop: true,
              allowSyntheticDefaultImports: true,
            },
          },
        ],
      },
    },
    {
      displayName: 'integration',
      preset: 'ts-jest',
      testEnvironment: 'node',
      roots: ['<rootDir>/apps', '<rootDir>/packages'],
      testMatch: ['**/*.integration.test.ts'],
      moduleNameMapper: {
        '^@io/shared$': '<rootDir>/packages/shared/src/index.ts',
      },
      transform: {
        '^.+\\.ts$': [
          'ts-jest',
          {
            tsconfig: {
              module: 'CommonJS',
              target: 'ES2022',
              esModuleInterop: true,
            },
          },
        ],
      },
    },
    {
      displayName: 'e2e',
      preset: 'ts-jest',
      testEnvironment: 'node',
      roots: ['<rootDir>/apps', '<rootDir>/packages'],
      testMatch: ['**/*.e2e.test.ts'],
      moduleNameMapper: {
        '^@io/shared$': '<rootDir>/packages/shared/src/index.ts',
      },
      transform: {
        '^.+\\.ts$': [
          'ts-jest',
          {
            tsconfig: {
              module: 'CommonJS',
              target: 'ES2022',
              esModuleInterop: true,
            },
          },
        ],
      },
    },
  ],
  
  // Coverage configuration
  collectCoverageFrom: [
    'packages/**/*.ts',
    '!**/*.d.ts',
    '!**/node_modules/**',
    '!**/dist/**',
    '!**/*.test.ts',
    '!**/*.spec.ts',
    '!**/test/**',
    '!**/index.ts',
    '!packages/shared/src/utils/logger.ts',      // Utility, no business logic
    '!packages/shared/src/utils/serializer.ts',  // Utility, no business logic
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80,
    },
  },
  coveragePathIgnorePatterns: [
    '/node_modules/',
    '/dist/',
    '.test.ts$',
    '.spec.ts$',
    'apps/',  // Apps coverage will be tested with integration/e2e tests
  ],
};
