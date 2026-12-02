'use strict';

/**
 * services/geminiService.js
 * ---------------------------------------------------------------------------
 * Gemini AI integration for:
 *   1. generateQuestions  — structured JSON question drafts (never auto-published)
 *   2. explainAnswer      — educational explanation for a given question
 *   3. learningAssistant  — Q&A with strict medical safety guardrails
 *
 * Safety rules (enforced in every prompt):
 *   - Educational content only. No diagnosis, no prescriptions, no dosages.
 *   - No identifiable patient data.
 *   - Always include a learning-focus disclaimer.
 * ---------------------------------------------------------------------------
 */

const crypto = require('crypto');
const { getModel } = require('../config/gemini');
const appConfig = require('../config/app');
const aiUsage = require('./aiUsageService');
const { AI_FEATURE, DIFFICULTY, QUESTION_TYPE } = require('../utils/constants');

// ---------------------------------------------------------------------------
// Shared safety preamble
// ---------------------------------------------------------------------------

const SAFETY_PREAMBLE = `You are an educational medical content generator for MedQuest AI, a medical quiz platform used by medical students and healthcare learners.

STRICT RULES — never break these:
1. Provide ONLY educational information. Never diagnose a patient, never prescribe treatment, never recommend specific drug dosages.
2. Never include identifiable patient information.
3. Never claim this content is accredited medical qualification or authorization to practise.
4. If the request is not educational, respond with a JSON object containing only: {"error": "This assistant provides educational medical information only."}
5. Base content on well-established medical knowledge. If uncertain, omit rather than fabricate references.`;

// ---------------------------------------------------------------------------
// Resilient Gemini call wrapper
// ---------------------------------------------------------------------------
// Handles:
//   - 503 Service Unavailable (Google overload) → retry same model with backoff
//   - 429 Too Many Requests → retry with backoff
//   - Persistent failure → fall back to alternative models in FALLBACK_MODELS
//
// Returns { response, modelUsed } or throws the final error.
// ---------------------------------------------------------------------------
const FALLBACK_MODELS = [
  null,                       // primary from .env (gemini-3.5-flash-lite)
  'gemini-3.1-flash-lite',    // older lite — stable, not capacity-constrained
  'gemini-3.8-flash',         // current flagship — may work if capacity recovers
  'gemini-flash-latest',      // alias (last resort)
];

// 404 = retired model; 503 = capacity; 429 = rate limit; 500 = transient
const RETRYABLE_STATUSES = [503, 502, 500, 429, 404];
const MAX_ATTEMPTS_PER_MODEL = 2;
const BACKOFF_MS = [1000, 2000];  // snappier than before    // was [2000, 5000] — snappier

function isRetryableError(err) {
  if (!err) return false;
  const status = err.status || err.statusCode || 0;
  if (RETRYABLE_STATUSES.includes(status)) return true;
  const msg = String(err.message || '');
  return /503|502|429|404|service unavailable|high demand|rate limit|overload|not found|no longer available/i.test(msg);
}

function isModelRetiredError(err) {
  if (!err) return false;
  const status = err.status || err.statusCode || 0;
  const msg = String(err.message || '');
  return status === 404 || /404|not found|no longer available|deprecated/i.test(msg);
}

async function delay(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function callGemini({ prompt, json = true, maxOutputTokens }) {
  const primaryModel = appConfig.gemini.model;
  const modelsToTry = FALLBACK_MODELS.map((m) => m || primaryModel);
  const uniqueModels = [...new Set(modelsToTry)];

  let lastError = null;

  for (let mi = 0; mi < uniqueModels.length; mi++) {
    const modelName = uniqueModels[mi];
    const isFallback = modelName !== primaryModel;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt++) {
      try {
        const { GoogleGenerativeAI } = require('@google/generative-ai');
        const genAI = new GoogleGenerativeAI(appConfig.gemini.apiKey);
        const generationConfig = {
          temperature: appConfig.gemini.temperature,
          maxOutputTokens: maxOutputTokens || appConfig.gemini.maxOutputTokens,
        };
        if (json) generationConfig.responseMimeType = 'application/json';

        const model = genAI.getGenerativeModel({ model: modelName, generationConfig });
        const result = await model.generateContent(prompt);
        return { result, modelUsed: modelName };
      } catch (err) {
        lastError = err;
        const retryable = isRetryableError(err);

        if (!retryable) {
          // Hard failure (bad prompt, invalid key, etc.) — surface immediately
          throw err;
        }

        // Retired model: don't waste retries — switch to next model immediately
        if (isModelRetiredError(err)) {
          console.warn('[gemini] ' + modelName + ' is retired/not found (404) — skipping to next model');
          break;
        }

        if (attempt < MAX_ATTEMPTS_PER_MODEL) {
          const wait = BACKOFF_MS[attempt - 1] || 2500;
          console.warn('[gemini] attempt ' + attempt + ' on ' + modelName + ' hit ' + (err.status || 'error') + ' — retrying in ' + wait + 'ms');
          await delay(wait);
        } else if (mi < uniqueModels.length - 1) {
          console.warn('[gemini] ' + modelName + ' exhausted after ' + MAX_ATTEMPTS_PER_MODEL + ' attempts — falling back to ' + uniqueModels[mi + 1]);
        }
      }
    }
  }

  // All models + all retries failed
  throw lastError || new Error('All Gemini models unavailable');
}

// ---------------------------------------------------------------------------
// 1. Question generation
// ---------------------------------------------------------------------------

const QUESTION_SCHEMA_INSTRUCTION = `Return ONLY a valid JSON object with this exact structure:
{
  "questions": [
    {
      "text": "string (the question stem, 10-4000 chars)",
      "type": "single_best_answer" | "multiple_response" | "true_false" | "clinical_scenario" | "case_based",
      "difficulty": "beginner" | "intermediate" | "advanced" | "expert",
      "options": [
        { "label": "A", "text": "string", "isCorrect": true },
        { "label": "B", "text": "string", "isCorrect": false }
      ],
      "explanation": {
        "correctReason": "string",
        "wrongReasons": { "B": "string", "C": "string" },
        "concept": "string",
        "clinicalRelevance": "string",
        "examTip": "string"
      },
      "learningObjectives": ["string"],
      "references": ["string"]
    }
  ]
}`;

/**
 * Generate draft questions via Gemini. Does NOT save them — caller decides.
 * @param {object} params
 * @param {string} params.departmentName
 * @param {string} params.specialtyName
 * @param {string} [params.topicName]
 * @param {string} params.difficulty
 * @param {number} params.count
 * @param {string} [params.type]
 * @param {string} [params.format]   "clinical_case" | "theoretical"
 * @param {string} [params.userId]
 * @returns {Promise<{ questions: object[], raw: string, latencyMs: number }>}
 */
async function generateQuestions(params) {
  const {
    departmentName, specialtyName, topicName,
    difficulty, count, type = 'single_best_answer', format = 'theoretical', userId,
  } = params;

  const prompt = `${SAFETY_PREAMBLE}

Generate exactly ${count} medical examination question(s).

Context:
- Department: ${departmentName}
- Specialty: ${specialtyName}
${topicName ? `- Topic: ${topicName}` : ''}
- Difficulty: ${difficulty}
- Question type: ${type}
- Format: ${format}

${QUESTION_SCHEMA_INSTRUCTION}

Ensure:
- Exactly one correct option for single_best_answer, at least one for multiple_response.
- Every wrong option has a corresponding entry in wrongReasons.
- No duplicate questions within the batch.
- Content is accurate and exam-appropriate.`;

  const started = Date.now();

  try {
    const { result, modelUsed } = await callGemini({ prompt, json: true });
    const latencyMs = Date.now() - started;
    const raw = result.response.text();
    if (modelUsed !== appConfig.gemini.model) {
      console.log('[gemini] used fallback model: ' + modelUsed);
    }

    // Validate + normalize
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw Object.assign(new Error('Gemini returned malformed JSON'), { code: 'AI_MALFORMED_JSON' });
    }

    if (!parsed || !Array.isArray(parsed.questions)) {
      throw Object.assign(new Error('Gemini response missing questions array'), { code: 'AI_INVALID_SHAPE' });
    }

    // Lightweight shape validation (deep model validation happens on save)
    const valid = [];
    for (const q of parsed.questions) {
      if (!q.text || typeof q.text !== 'string') continue;
      if (!Array.isArray(q.options) || q.options.length < 2) continue;
      const labels = q.options.map((o) => String(o.label || '').toUpperCase());
      if (new Set(labels).size !== labels.length) continue;
      valid.push(q);
    }

    if (valid.length === 0) {
      throw Object.assign(new Error('No valid questions in Gemini response'), { code: 'AI_NO_VALID_QUESTIONS' });
    }

    await aiUsage.record({
      userId,
      feature: AI_FEATURE.QUESTION_GENERATION,
      model: appConfig.gemini.model,
      success: true,
      latencyMs,
      requestPayload: prompt,
    });

    return { questions: valid.slice(0, count), raw, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - started;
    await aiUsage.record({
      userId,
      feature: AI_FEATURE.QUESTION_GENERATION,
      model: appConfig.gemini.model,
      success: false,
      latencyMs,
      errorCode: err.code || 'AI_ERROR',
      errorMessage: err.message,
      requestPayload: prompt,
    });
    throw err;
  }
}

// ---------------------------------------------------------------------------
// 2. Answer explanation
// ---------------------------------------------------------------------------

/**
 * Generate an educational explanation for a question.
 * @param {object} params
 * @param {string} params.questionText
 * @param {Array<{label: string, text: string, isCorrect: boolean}>} params.options
 * @param {string} [params.userId]
 * @returns {Promise<object>}
 */
async function explainAnswer(params) {
  const { questionText, options, userId } = params;

  const optionList = options
    .map((o) => `${o.label}. ${o.text}${o.isCorrect ? ' (CORRECT)' : ''}`)
    .join('\n');

  const prompt = `${SAFETY_PREAMBLE}

Explain this medical exam question for a learner.

Question: ${questionText}

Options:
${optionList}

Return ONLY valid JSON:
{
  "correctAnswer": "string (the correct option label)",
  "whyCorrect": "string",
  "whyOthersWrong": { "B": "string", "C": "string" },
  "keyConcept": "string",
  "clinicalRelevance": "string",
  "examTip": "string",
  "furtherStudy": ["string"]
}`;

  const started = Date.now();

  try {
    const { result, modelUsed } = await callGemini({ prompt, json: true });
    const latencyMs = Date.now() - started;
    const raw = result.response.text();
    if (modelUsed !== appConfig.gemini.model) {
      console.log('[gemini] used fallback model: ' + modelUsed);
    }

    let parsed;
    try { parsed = JSON.parse(raw); }
    catch { throw Object.assign(new Error('Malformed JSON from Gemini'), { code: 'AI_MALFORMED_JSON' }); }

    await aiUsage.record({
      userId, feature: AI_FEATURE.ANSWER_EXPLANATION,
      model: appConfig.gemini.model, success: true, latencyMs, requestPayload: prompt,
    });

    return parsed;
  } catch (err) {
    const latencyMs = Date.now() - started;
    await aiUsage.record({
      userId, feature: AI_FEATURE.ANSWER_EXPLANATION,
      model: appConfig.gemini.model, success: false, latencyMs,
      errorCode: err.code || 'AI_ERROR', errorMessage: err.message, requestPayload: prompt,
    });
    throw err;
  }
}

// ---------------------------------------------------------------------------
// 3. Learning assistant
// ---------------------------------------------------------------------------

const ASSISTANT_SYSTEM = `${SAFETY_PREAMBLE}

You are the MedQuest AI Learning Assistant. Answer questions from medical learners about:
- Difficult medical concepts
- Exam answer clarifications
- Additional practice scenarios
- Study recommendations

STRICT CONSTRAINTS:
- NEVER suggest specific drug names, brands, or dosages.
- NEVER provide personal medical advice or diagnose.
- If the user asks for treatment of a real patient, respond: "I can only provide educational information. Please consult a qualified healthcare provider for patient care."
- Always end with: "This is educational content, not medical advice."

Return ONLY valid JSON:
{
  "answer": "string (your explanation)",
  "keyPoints": ["string"],
  "suggestedTopics": ["string"],
  "disclaimer": "This is educational content, not medical advice."
}`;

/**
 * Learning assistant Q&A.
 * @param {{ question: string, userId?: string }} params
 * @returns {Promise<object>}
 */
async function learningAssistant({ question, userId }) {
  const prompt = `${ASSISTANT_SYSTEM}

Learner question: ${question}`;

  const started = Date.now();

  try {
    const { result, modelUsed } = await callGemini({ prompt, json: true });
    const latencyMs = Date.now() - started;
    const raw = result.response.text();
    if (modelUsed !== appConfig.gemini.model) {
      console.log('[gemini] used fallback model: ' + modelUsed);
    }

    let parsed;
    try { parsed = JSON.parse(raw); }
    catch { throw Object.assign(new Error('Malformed JSON from Gemini'), { code: 'AI_MALFORMED_JSON' }); }

    // Safety kill-switch: reject if answer contains dosage patterns
    const dosagePattern = /\b\d+\s*(mg|ml|mcg|g|units)\b/i;
    if (parsed.answer && dosagePattern.test(parsed.answer)) {
      parsed.answer = 'I can explain the concepts behind your question, but I am not permitted to provide medication dosages. Please consult a qualified healthcare provider for specific treatment information.';
      parsed.keyPoints = [];
    }

    await aiUsage.record({
      userId, feature: AI_FEATURE.LEARNING_ASSISTANT,
      model: appConfig.gemini.model, success: true, latencyMs, requestPayload: prompt,
    });

    return parsed;
  } catch (err) {
    const latencyMs = Date.now() - started;
    await aiUsage.record({
      userId, feature: AI_FEATURE.LEARNING_ASSISTANT,
      model: appConfig.gemini.model, success: false, latencyMs,
      errorCode: err.code || 'AI_ERROR', errorMessage: err.message, requestPayload: prompt,
    });
    throw err;
  }
}


// ---------------------------------------------------------------------------
// FAST question generation (for on-demand exams)
// ---------------------------------------------------------------------------
// Same Gemini call, drastically reduced output. The lean prompt asks only for:
//   { text, options (4 strings), correct (letter), explanation (1-2 sentences) }
// ~120 tokens per question instead of ~700. 5 questions in ~6-10 seconds.
//
// Downstream (resultsService, Phase 19) still works — the Question model
// accepts empty wrongReasons/concept/etc. The correctReason is populated.
// ---------------------------------------------------------------------------
async function generateFastQuestions(params) {
  const { departmentName, specialtyName, difficulty = 'intermediate', count = 3, userId } = params;
  const n = Math.min(10, Math.max(1, Number(count) || 3));
  const hasSpecialty = !!specialtyName;

  const focusLine = hasSpecialty
    ? `SPECIFIC SPECIALTY: ${specialtyName}`
    : `SPECIFIC SPECIALTY: (any specialty within ${departmentName})`;

  const strictnessRules = hasSpecialty
    ? `1. EVERY question MUST test knowledge that is UNIQUE to ${specialtyName}.
2. Do NOT generate questions that could belong to any OTHER ${departmentName} specialty.
3. Do NOT generate generic ${departmentName} questions that merely mention ${specialtyName}.
4. If you are uncertain whether a question truly tests ${specialtyName}, OMIT it and write a different one.
5. For each question, include a "topic" field naming the specific sub-topic within ${specialtyName} (e.g., "Arrhythmias", "Heart Failure", "Valvular Disease"). The topic MUST belong to ${specialtyName}, not to a sibling specialty.`
    : `1. Questions may span any specialty within ${departmentName}.
2. For each question, include a "topic" field naming the specific sub-topic.`;

  const prompt = `Generate exactly ${n} medical multiple-choice questions.

FOCUS AREA:
  Department: ${departmentName}
  ${focusLine}
  Difficulty: ${difficulty}

CRITICAL REQUIREMENTS:
${strictnessRules}

Return ONLY a valid JSON object with this exact shape:
{"questions":[{"text":"the question stem","topic":"specific sub-topic","options":["A text","B text","C text","D text"],"correct":"A","explanation":"1-2 sentence educational explanation"}]}

Rules:
- 4 options per question, labeled A, B, C, D (implied by array order)
- exactly one correct answer
- plain English, no markdown, no code fences
- explanation: 1-2 sentences max
- the "topic" field is mandatory
- Return only the JSON object, no prose before or after`;

  const started = Date.now();
  const timeoutMs = appConfig.gemini.timeoutMs || 45000;

  try {
    const { result, modelUsed } = await Promise.race([
      callGemini({ prompt, json: true }),
      new Promise((_, reject) =>
        setTimeout(
          () => reject(Object.assign(new Error('AI generation timed out after ' + timeoutMs + 'ms'), { code: 'AI_TIMEOUT' })),
          timeoutMs
        )
      ),
    ]);

    const latencyMs = Date.now() - started;
    const raw = result.response.text();
    if (modelUsed !== appConfig.gemini.model) {
      console.log('[gemini] used fallback model: ' + modelUsed);
    }

    let parsed;
    try { parsed = JSON.parse(raw); }
    catch { throw Object.assign(new Error('Malformed JSON from Gemini'), { code: 'AI_MALFORMED_JSON' }); }

    if (!parsed || !Array.isArray(parsed.questions)) {
      throw Object.assign(new Error('Invalid AI response shape'), { code: 'AI_INVALID_SHAPE' });
    }

    const LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

    const converted = parsed.questions.map((q) => {
      const correct = String(q.correct || 'A').toUpperCase().trim();
      const rawOpts = q.options || [];
      const options = [];

      if (Array.isArray(rawOpts)) {
        for (let i = 0; i < rawOpts.length; i += 1) {
          const label = LABELS[i];
          options.push({
            label,
            text: String(rawOpts[i] || '').trim(),
            isCorrect: label === correct,
          });
        }
      } else if (rawOpts && typeof rawOpts === 'object') {
        for (const label of LABELS) {
          if (rawOpts[label]) {
            options.push({
              label,
              text: String(rawOpts[label]).trim(),
              isCorrect: label === correct,
            });
          }
        }
      }

      // Guarantee exactly one correct option
      const correctCount = options.filter((o) => o.isCorrect).length;
      if (correctCount === 0 && options.length > 0) options[0].isCorrect = true;

      return {
        text: String(q.text || '').trim(),
        topicHint: String(q.topic || '').trim().slice(0, 200),
        type: 'single_best_answer',
        difficulty,
        options,
        explanation: {
          correctReason: String(q.explanation || '').trim(),
          wrongReasons: {},
          concept: String(q.topic || '').trim(),
          clinicalRelevance: '',
          examTip: '',
          furtherReading: [],
        },
        learningObjectives: [],
        references: [],
      };
    }).filter((q) => q.text && q.options.length >= 2);

    await aiUsage.record({
      userId,
      feature: AI_FEATURE.QUESTION_GENERATION,
      model: appConfig.gemini.model,
      success: true,
      latencyMs,
      requestPayload: prompt,
    });

    return { questions: converted, raw, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - started;
    await aiUsage.record({
      userId,
      feature: AI_FEATURE.QUESTION_GENERATION,
      model: appConfig.gemini.model,
      success: false,
      latencyMs,
      errorCode: err.code || 'AI_ERROR',
      errorMessage: err.message,
      requestPayload: prompt,
    });
    throw err;
  }
}

module.exports = { generateQuestions, generateFastQuestions, explainAnswer, learningAssistant };