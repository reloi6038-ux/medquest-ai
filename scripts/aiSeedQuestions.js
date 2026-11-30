'use strict';

/**
 * scripts/aiSeedQuestions.js
 * ---------------------------------------------------------------------------
 * Bulk AI question generation across the medical taxonomy using Gemini.
 *
 * Usage:
 *   node scripts/aiSeedQuestions.js [options]
 *
 * Options:
 *   --department <slug>       Target a single department (e.g., internal-medicine)
 *   --specialty <name>        Target a single specialty (requires --department)
 *   --all-departments         Generate for all 6 departments (one call per dept)
 *   --all-specialties         Generate for every specialty (72 calls — slow!)
 *   --count <n>               Questions per API call (default: 3, max: 10)
 *   --difficulty <level>      beginner | intermediate | advanced | expert
 *                             (default: rotates through intermediate/advanced)
 *   --format <type>           theoretical | clinical_case (default: clinical_case)
 *   --publish                 Publish immediately (default: pending_review)
 *   --dry-run                 No API calls, no saves — just show plan
 *   --delay-ms <ms>           Delay between API calls (default: 4500)
 *   --max <n>                 Safety cap on total API calls
 *   --yes                     Skip confirmation prompts (for automation)
 *   --help                    Show this help
 *
 * Examples:
 *   node scripts/aiSeedQuestions.js --department internal-medicine --specialty Cardiology --count 5 --publish
 *   node scripts/aiSeedQuestions.js --all-departments --count 3 --publish
 *   node scripts/aiSeedQuestions.js --all-specialties --count 1 --publish --max 20
 */

require('../config/app');
const { connectDB, closeDb } = require('../config/database');
const User = require('../models/User');
const Department = require('../models/Department');
const Specialty = require('../models/Specialty');
const Question = require('../models/Question');
const geminiService = require('../services/geminiService');
const { fingerprint } = require('../utils/fingerprint');
const appConfig = require('../config/app');

// ---------------------------------------------------------------------------
// Arg parsing
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const args = {
    department: null, specialty: null,
    allDepartments: false, allSpecialties: false,
    count: 3, difficulty: null, format: 'clinical_case',
    publish: false, dryRun: false, delayMs: 4500, max: 0, yes: false, help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = argv[i + 1];
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--department') { args.department = next; i += 1; }
    else if (a === '--specialty') { args.specialty = next; i += 1; }
    else if (a === '--all-departments') args.allDepartments = true;
    else if (a === '--all-specialties') args.allSpecialties = true;
    else if (a === '--count') { args.count = Math.min(10, Math.max(1, Number(next) || 3)); i += 1; }
    else if (a === '--difficulty') { args.difficulty = next; i += 1; }
    else if (a === '--format') { args.format = next; i += 1; }
    else if (a === '--publish') args.publish = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--delay-ms') { args.delayMs = Math.max(0, Number(next) || 0); i += 1; }
    else if (a === '--max') { args.max = Math.max(0, Number(next) || 0); i += 1; }
    else if (a === '--yes' || a === '-y') args.yes = true;
  }
  return args;
}

function showHelp() {
  console.log(`
AI question generation for MedQuest AI

USAGE
  node scripts/aiSeedQuestions.js [options]

TARGET (pick one)
  --department <slug>       e.g., internal-medicine, surgery, basic-medical-sciences
  --department <slug> --specialty <name>
                            e.g., --department internal-medicine --specialty Cardiology
  --all-departments         One API call per department (fast, ~6 calls)
  --all-specialties         One API call per specialty (slow, ~72 calls)

OPTIONS
  --count <n>               Questions per API call (1-10, default 3)
  --difficulty <level>      beginner | intermediate | advanced | expert (default: rotating)
  --format <type>           theoretical | clinical_case (default clinical_case)
  --publish                 Publish immediately (default: pending_review)
  --dry-run                 Show plan only, no API calls
  --delay-ms <ms>           Delay between calls (default 4500ms = safe for 15 RPM)
  --max <n>                 Cap total API calls (safety net for --all-specialties)
  --yes                     Skip confirmation

EXAMPLES
  # Just a quick set to unblock exam testing:
  node scripts/aiSeedQuestions.js --all-departments --count 3 --publish

  # Deep Cardiology set:
  node scripts/aiSeedQuestions.js --department internal-medicine --specialty Cardiology --count 8 --publish

  # Preview without spending API quota:
  node scripts/aiSeedQuestions.js --all-departments --dry-run

NOTES
  - Free-tier Gemini has rate limits (~15 RPM). The default 4.5s delay keeps you safe.
  - Duplicate questions are skipped via fingerprint comparison.
  - Questions failing validation are logged and skipped — the run continues.
`);
}

// ---------------------------------------------------------------------------
// Difficulty rotation
// ---------------------------------------------------------------------------
const DIFFICULTY_CYCLE = ['intermediate', 'advanced', 'beginner', 'advanced'];

function pickDifficulty(override, index) {
  if (override) return override;
  return DIFFICULTY_CYCLE[index % DIFFICULTY_CYCLE.length];
}

// ---------------------------------------------------------------------------
// Save a single AI-generated question
// ---------------------------------------------------------------------------
async function saveQuestion(aiQ, { dept, spec, admin, publish }) {
  const options = (aiQ.options || []).map((o) => ({
    label: String(o.label || '').trim().toUpperCase(),
    text: String(o.text || '').trim(),
    isCorrect: o.isCorrect === true,
  }));

  const fp = fingerprint({ text: aiQ.text, options });

  // Duplicate check (any status — prevents wasted published slots)
  const existing = await Question.findOne({ fingerprint: fp });
  if (existing) {
    return { skipped: true, reason: 'duplicate', questionId: existing._id.toString() };
  }

  const explanation = aiQ.explanation || {};
  const wrongReasons = {};
  if (explanation.wrongReasons && typeof explanation.wrongReasons === 'object') {
    for (const [k, v] of Object.entries(explanation.wrongReasons)) {
      wrongReasons[String(k).trim().toUpperCase()] = String(v);
    }
  }

  const now = new Date();

  try {
    const doc = await Question.create({
      department: dept._id,
      specialty: spec._id,
      text: aiQ.text,
      type: aiQ.type || 'single_best_answer',
      difficulty: aiQ.difficulty || 'intermediate',
      options,
      explanation: {
        correctReason: explanation.correctReason || '',
        wrongReasons,
        concept: explanation.concept || '',
        clinicalRelevance: explanation.clinicalRelevance || '',
        examTip: explanation.examTip || '',
        furtherReading: Array.isArray(explanation.furtherReading) ? explanation.furtherReading : [],
      },
      learningObjectives: Array.isArray(aiQ.learningObjectives) ? aiQ.learningObjectives : [],
      references: Array.isArray(aiQ.references) ? aiQ.references : [],
      status: publish ? 'published' : 'pending_review',
      source: 'ai_generated',
      createdBy: admin._id,
      fingerprint: fp,
      publishedAt: publish ? now : undefined,
      aiMetadata: {
        model: appConfig.gemini.model,
        generatedAt: now,
        confidence: typeof aiQ.confidence === 'number' ? aiQ.confidence : undefined,
        reviewedBy: publish ? admin._id : undefined,
        reviewedAt: publish ? now : undefined,
        reviewNotes: publish ? 'Auto-published via aiSeedQuestions script' : '',
      },
    });
    return { created: true, questionId: doc._id.toString(), difficulty: doc.difficulty, text: doc.text };
  } catch (err) {
    // E11000 duplicate fingerprint (rare race)
    if (err && err.code === 11000) {
      return { skipped: true, reason: 'duplicate-key', error: err.message };
    }
    // Validation failure (e.g., multiple correct answers for single-best-answer)
    return { failed: true, reason: 'validation', error: err.message };
  }
}

// ---------------------------------------------------------------------------
// Generate a batch for one (department, specialty) pair
// ---------------------------------------------------------------------------
async function generateBatch({ dept, spec, difficulty, count, format, admin, publish, dryRun }) {
  const label = `${dept.name} → ${spec.name}`;
  console.log(`\n▸ ${label} (${difficulty}) — generating ${count} question(s)…`);

  if (dryRun) {
    console.log(`  [dry-run] would call Gemini for ${count} questions`);
    return { created: 0, skipped: 0, failed: 0 };
  }

  let result;
  try {
    result = await geminiService.generateQuestions({
      departmentName: dept.name,
      specialtyName: spec.name,
      topicName: undefined,
      difficulty,
      count,
      type: 'single_best_answer',
      format,
      userId: admin._id.toString(),
    });
  } catch (err) {
    console.error(`  ✗ Gemini call failed: ${err.message}`);
    return { created: 0, skipped: 0, failed: count, apiFailed: true };
  }

  const aiQuestions = result.questions || [];
  console.log(`  Gemini returned ${aiQuestions.length} question(s) (${result.latencyMs}ms)`);

  let created = 0, skipped = 0, failed = 0;

  for (let i = 0; i < aiQuestions.length; i += 1) {
    const q = aiQuestions[i];
    const saveResult = await saveQuestion(q, { dept, spec, admin, publish });
    if (saveResult.created) {
      created += 1;
      console.log(`  ✓ [${i + 1}/${aiQuestions.length}] ${saveResult.difficulty} — ${saveResult.text.slice(0, 70)}${saveResult.text.length > 70 ? '…' : ''}`);
    } else if (saveResult.skipped) {
      skipped += 1;
      console.log(`  ⊘ [${i + 1}/${aiQuestions.length}] skipped (${saveResult.reason})`);
    } else {
      failed += 1;
      console.log(`  ✗ [${i + 1}/${aiQuestions.length}] failed: ${saveResult.error}`);
    }
  }

  return { created, skipped, failed };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) { showHelp(); process.exit(0); }

  console.log('─'.repeat(64));
  console.log('  MedQuest AI — Bulk Question Generator');
  console.log('─'.repeat(64));
  console.log(`  Model    : ${appConfig.gemini.model}`);
  console.log(`  Publish  : ${args.publish ? 'YES (skip review)' : 'no (pending_review)'}`);
  console.log(`  Count    : ${args.count} per call`);
  console.log(`  Format   : ${args.format}`);
  console.log(`  Delay    : ${args.delayMs}ms between calls`);
  if (args.dryRun) console.log(`  Mode     : DRY RUN — no API calls, no saves`);
  console.log('─'.repeat(64));

  if (!args.department && !args.allDepartments && !args.allSpecialties) {
    console.error('\nERROR: no target specified. Use --department, --all-departments, or --all-specialties.\n');
    showHelp();
    process.exit(1);
  }

  await connectDB();

  try {
    const admin = await User.findOne({ email: 'admin@medquest.local' });
    if (!admin) {
      console.error('\nERROR: admin@medquest.local not found. Create it first (see Phase 17).');
      process.exit(1);
    }

    // Build the list of (dept, spec) pairs to process
    const targets = [];

    if (args.allDepartments) {
      const depts = await Department.find({ isActive: true }).sort({ displayOrder: 1 });
      if (depts.length === 0) {
        console.error('ERROR: no departments in DB. Run scripts/seedDepartments.js first.');
        process.exit(1);
      }
      for (const d of depts) {
        // Use the first specialty as a representative sample for a "mixed dept" feel
        const specs = await Specialty.find({ department: d._id, isActive: true }).sort({ displayOrder: 1 });
        if (specs.length === 0) {
          console.log(`  ⚠ ${d.name}: no specialties — skipping`);
          continue;
        }
        // Generate one batch per department, assigned to the department's first specialty
        // (this keeps questions "attached" to a specialty for analytics)
        targets.push({ dept: d, spec: specs[0] });
      }
    } else if (args.allSpecialties) {
      const depts = await Department.find({ isActive: true });
      for (const d of depts) {
        const specs = await Specialty.find({ department: d._id, isActive: true });
        for (const s of specs) {
          targets.push({ dept: d, spec: s });
        }
      }
    } else if (args.department) {
      const dept = await Department.findOne({ slug: args.department });
      if (!dept) {
        console.error(`ERROR: department "${args.department}" not found.`);
        const all = await Department.find({}, 'slug name').lean();
        console.error('Available departments:');
        all.forEach((d) => console.error(`  - ${d.slug} (${d.name})`));
        process.exit(1);
      }
      if (args.specialty) {
        const spec = await Specialty.findOne({ department: dept._id, name: new RegExp(`^${args.specialty}$`, 'i') });
        if (!spec) {
          console.error(`ERROR: specialty "${args.specialty}" not found in ${dept.name}.`);
          const all = await Specialty.find({ department: dept._id }, 'name').lean();
          console.error('Available:');
          all.forEach((s) => console.error(`  - ${s.name}`));
          process.exit(1);
        }
        targets.push({ dept, spec });
      } else {
        // Whole department — one call per specialty would be ideal but slow.
        // For a department-level request, use 1 call but assign to first specialty.
        const specs = await Specialty.find({ department: dept._id, isActive: true }).sort({ displayOrder: 1 });
        if (specs.length === 0) {
          console.error(`ERROR: department ${dept.name} has no specialties.`);
          process.exit(1);
        }
        targets.push({ dept, spec: specs[0] });
      }
    }

    // Apply --max cap
    let cappedTargets = targets;
    let capped = false;
    if (args.max > 0 && targets.length > args.max) {
      cappedTargets = targets.slice(0, args.max);
      capped = true;
    }

    console.log(`\nPlan: ${cappedTargets.length} API call(s), ${cappedTargets.length * args.count} question(s) max`);
    if (capped) console.log(`  (capped from ${targets.length} by --max ${args.max})`);

    // Confirmation for large runs
    const estimatedSeconds = cappedTargets.length * (args.delayMs / 1000 + 8);
    console.log(`Estimated time: ~${Math.ceil(estimatedSeconds / 60)} minute(s)`);

    if (!args.yes && !args.dryRun && cappedTargets.length > 10) {
      console.log('\n⚠ This is a large run. Re-run with --yes to proceed, or press Ctrl+C to cancel.');
      // In non-interactive environments this would block; give a 5s grace period
      await new Promise((r) => setTimeout(r, 5000));
    }

    // Process targets
    let totalCreated = 0, totalSkipped = 0, totalFailed = 0, apiFailed = 0;

    for (let i = 0; i < cappedTargets.length; i += 1) {
      const { dept, spec } = cappedTargets[i];
      const difficulty = pickDifficulty(args.difficulty, i);

      const result = await generateBatch({
        dept, spec, difficulty, count: args.count, format: args.format,
        admin, publish: args.publish, dryRun: args.dryRun,
      });

      totalCreated += result.created || 0;
      totalSkipped += result.skipped || 0;
      totalFailed += result.failed || 0;
      if (result.apiFailed) apiFailed += 1;

      // Delay between calls (except after the last)
      if (i < cappedTargets.length - 1 && args.delayMs > 0 && !args.dryRun) {
        await new Promise((r) => setTimeout(r, args.delayMs));
      }
    }

    // Summary
    console.log('\n' + '─'.repeat(64));
    console.log('  SUMMARY');
    console.log('─'.repeat(64));
    console.log(`  Questions created : ${totalCreated}`);
    console.log(`  Skipped (dup)     : ${totalSkipped}`);
    console.log(`  Failed            : ${totalFailed}`);
    console.log(`  API calls failed  : ${apiFailed}`);
    console.log(`  Status            : ${args.publish ? 'published' : 'pending_review'}`);
    if (!args.publish && totalCreated > 0) {
      console.log(`\n  Next step: review and approve at:`);
      console.log(`    POST /api/admin/questions/:id/approve-publish`);
    }
    console.log('─'.repeat(64));

  } finally {
    await closeDb();
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('\nFATAL:', err);
  process.exit(1);
});