'use strict';

/**
 * config/gemini.js
 * ---------------------------------------------------------------------------
 * Singleton Gemini client. Only imported server-side.
 *
 * The API key NEVER leaves this module — services call `generate()` which
 * handles the SDK internally.
 * ---------------------------------------------------------------------------
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');
const appConfig = require('./app');

const genAI = new GoogleGenerativeAI(appConfig.gemini.apiKey);

/**
 * Get a configured model instance.
 * @param {{ json?: boolean }} [opts]
 * @returns {import('@google/generative-ai').GenerativeModel}
 */
function getModel(opts = {}) {
  const { json = false } = opts;
  const generationConfig = {
    temperature: appConfig.gemini.temperature,
    maxOutputTokens: appConfig.gemini.maxOutputTokens,
  };
  if (json) {
    generationConfig.responseMimeType = 'application/json';
  }
  return genAI.getGenerativeModel({
    model: appConfig.gemini.model,
    generationConfig,
  });
}

module.exports = { getModel };