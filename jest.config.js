'use strict';

/**
 * jest.config.js
 * ---------------------------------------------------------------------------
 * Jest configuration.
 *
 * Key settings:
 *   - testEnvironment: node
 *   - runInBand (in package.json): sequential test files, safer with shared DB
 *   - detectOpenHandles/forceExit: handles lingering mongoose sockets
 *   - setupFiles: loads a dedicated .env.test before any test file runs
 * ---------------------------------------------------------------------------
 */

module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  setupFiles: ['<rootDir>/tests/setup.js'],
  testTimeout: 20000,
  verbose: true,
  collectCoverageFrom: [
    'services/**/*.js',
    'utils/**/*.js',
    'controllers/**/*.js',
    'middleware/**/*.js',
    '!**/node_modules/**',
  ],
};