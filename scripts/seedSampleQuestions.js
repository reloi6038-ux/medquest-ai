'use strict';

/**
 * scripts/seedSampleQuestions.js
 * Idempotent: skips questions whose fingerprint already exists.
 * All questions are published so they're immediately available to exams.
 */

require('../config/app');
const { connectDB, closeDb } = require('../config/database');
const User = require('../models/User');
const Department = require('../models/Department');
const Specialty = require('../models/Specialty');
const Question = require('../models/Question');
const { fingerprint } = require('../utils/fingerprint');

const SAMPLES = [
  // Cardiology
  {
    dept: 'internal-medicine', specialty: 'Cardiology', difficulty: 'intermediate',
    text: 'A 65-year-old man presents with crushing substernal chest pain radiating to the left arm. ECG shows ST elevation in leads II, III, and aVF. What is the most likely diagnosis?',
    options: [
      { label: 'A', text: 'Acute inferior myocardial infarction', isCorrect: true },
      { label: 'B', text: 'Acute pericarditis', isCorrect: false },
      { label: 'C', text: 'Aortic dissection', isCorrect: false },
      { label: 'D', text: 'Pulmonary embolism', isCorrect: false },
    ],
    explanation: {
      correctReason: 'ST elevation in leads II, III, and aVF with classic ischemic symptoms is diagnostic of an inferior STEMI, typically from right coronary artery occlusion.',
      wrongReasons: { B: 'Pericarditis produces diffuse, concave ST elevation with PR depression — not territorial.', C: 'Aortic dissection may cause chest pain but rarely produces territorial ST elevation.', D: 'PE causes right heart strain (S1Q3T3) rather than inferior ST elevation.' },
      concept: 'Inferior STEMI', clinicalRelevance: 'Requires emergent reperfusion — PCI or fibrinolytics.', examTip: 'II, III, aVF = inferior wall (RCA).',
    },
  },
  {
    dept: 'internal-medicine', specialty: 'Cardiology', difficulty: 'advanced',
    text: 'Which drug is first-line for acute STEMI reperfusion when primary PCI cannot be performed within 120 minutes of first medical contact?',
    options: [
      { label: 'A', text: 'Aspirin alone', isCorrect: false },
      { label: 'B', text: 'Fibrinolytic therapy (e.g., alteplase)', isCorrect: true },
      { label: 'C', text: 'Beta-blocker', isCorrect: false },
      { label: 'D', text: 'Nitroglycerin', isCorrect: false },
    ],
    explanation: {
      correctReason: 'Fibrinolytics are indicated within 12 hours of symptom onset when timely PCI is unavailable and there are no contraindications.',
      wrongReasons: { A: 'Aspirin is essential but not reperfusion therapy.', C: 'Beta-blockers reduce demand but do not restore flow.', D: 'Nitrates relieve ischemia but do not reperfuse.' },
      concept: 'STEMI reperfusion strategy', clinicalRelevance: 'Door-to-needle time should be <30 minutes.', examTip: 'PCI preferred if ≤120 min.',
    },
  },
  {
    dept: 'internal-medicine', specialty: 'Cardiology', difficulty: 'beginner',
    text: 'Which ECG finding is most specific for acute pericarditis?',
    options: [
      { label: 'A', text: 'Diffuse concave ST elevation with PR depression', isCorrect: true },
      { label: 'B', text: 'ST elevation in II, III, aVF only', isCorrect: false },
      { label: 'C', text: 'Tombstone ST elevation', isCorrect: false },
      { label: 'D', text: 'Delta wave', isCorrect: false },
    ],
    explanation: {
      correctReason: 'Diffuse concave ST elevation across multiple territories with reciprocal PR depression is characteristic of pericarditis.',
      wrongReasons: { B: 'Territorial ST elevation suggests MI.', C: 'Tombstone ST elevation is a sign of massive STEMI.', D: 'Delta wave indicates WPW, unrelated to pericarditis.' },
      concept: 'Pericarditis ECG changes', examTip: 'Diffuse ST elevation + PR depression = pericarditis.',
    },
  },
  // Respiratory
  {
    dept: 'internal-medicine', specialty: 'Respiratory Medicine', difficulty: 'beginner',
    text: 'A 60-year-old smoker with chronic productive cough has FEV1/FVC ratio of 0.55 after bronchodilator. What is the most likely diagnosis?',
    options: [
      { label: 'A', text: 'Asthma', isCorrect: false },
      { label: 'B', text: 'COPD', isCorrect: true },
      { label: 'C', text: 'Pulmonary fibrosis', isCorrect: false },
      { label: 'D', text: 'Pneumonia', isCorrect: false },
    ],
    explanation: {
      correctReason: 'A post-bronchodilator FEV1/FVC <0.70 in a symptomatic smoker confirms airflow obstruction consistent with COPD.',
      wrongReasons: { A: 'Asthma typically has reversible obstruction and variable symptoms.', C: 'Fibrosis causes restrictive, not obstructive, physiology.', D: 'Pneumonia is acute infection with fever and consolidation.' },
      concept: 'COPD diagnosis', examTip: 'Post-bronchodilator FEV1/FVC <0.70 = airflow obstruction.',
    },
  },
  {
    dept: 'internal-medicine', specialty: 'Respiratory Medicine', difficulty: 'intermediate',
    text: 'Which finding on CT pulmonary angiography is most suggestive of acute pulmonary embolism?',
    options: [
      { label: 'A', text: 'Bilateral ground-glass opacities', isCorrect: false },
      { label: 'B', text: 'Filling defect in a pulmonary artery', isCorrect: true },
      { label: 'C', text: 'Centrilobular emphysema', isCorrect: false },
      { label: 'D', text: 'Honeycombing', isCorrect: false },
    ],
    explanation: {
      correctReason: 'A filling defect within a pulmonary artery on CTPA is the direct sign of embolic thrombus.',
      wrongReasons: { A: 'Ground-glass opacities suggest infection or inflammation, not typical PE.', C: 'Emphysema is chronic structural change unrelated to PE.', D: 'Honeycombing indicates fibrosis (UIP pattern).' },
      concept: 'PE imaging', examTip: 'CTPA is first-line imaging for PE in stable patients.',
    },
  },
  // Surgery
  {
    dept: 'surgery', specialty: 'General Surgery', difficulty: 'intermediate',
    text: 'A 22-year-old man has RLQ pain, fever, and rebound tenderness. WBC is 15,000. What is the most appropriate next step?',
    options: [
      { label: 'A', text: 'Discharge with analgesia', isCorrect: false },
      { label: 'B', text: 'Appendectomy (or imaging followed by surgery)', isCorrect: true },
      { label: 'C', text: 'Barium enema', isCorrect: false },
      { label: 'D', text: 'Antibiotics only', isCorrect: false },
    ],
    explanation: {
      correctReason: 'Clinical picture suggests acute appendicitis; surgical management (or imaging followed by surgery) is definitive treatment.',
      wrongReasons: { A: 'Analgesia alone risks perforation.', C: 'Barium enema is contraindicated in suspected appendicitis.', D: 'Antibiotics alone have higher recurrence than appendectomy.' },
      concept: 'Acute appendicitis', examTip: 'Migratory pain + McBurney tenderness = classic.',
    },
  },
  {
    dept: 'surgery', specialty: 'General Surgery', difficulty: 'advanced',
    text: 'A patient has a firm, painless mass in the left breast and peau d\'orange appearance. What is the most appropriate first step?',
    options: [
      { label: 'A', text: 'Mammography and breast ultrasound, then biopsy', isCorrect: true },
      { label: 'B', text: 'Observation in 6 months', isCorrect: false },
      { label: 'C', text: 'Immediate mastectomy', isCorrect: false },
      { label: 'D', text: 'Antibiotics', isCorrect: false },
    ],
    explanation: {
      correctReason: 'Triple assessment (exam + imaging + biopsy) is the standard of care for suspicious breast masses.',
      wrongReasons: { B: 'Delay is unsafe with malignant features.', C: 'Surgery is preceded by tissue diagnosis.', D: 'Peau d\'orange is not treated empirically with antibiotics.' },
      concept: 'Breast cancer workup', examTip: 'Peau d\'orange = dermal lymphatic invasion.',
    },
  },
  // Anatomy
  {
    dept: 'basic-medical-sciences', specialty: 'Anatomy', difficulty: 'beginner',
    text: 'Which nerve is most commonly injured in a mid-shaft humeral fracture?',
    options: [
      { label: 'A', text: 'Axillary nerve', isCorrect: false },
      { label: 'B', text: 'Radial nerve', isCorrect: true },
      { label: 'C', text: 'Ulnar nerve', isCorrect: false },
      { label: 'D', text: 'Median nerve', isCorrect: false },
    ],
    explanation: {
      correctReason: 'The radial nerve winds in the spiral groove of the humerus and is vulnerable to injury in mid-shaft fractures, causing wrist drop.',
      wrongReasons: { A: 'Axillary nerve is injured in shoulder dislocations or proximal humerus fractures.', C: 'Ulnar nerve is injured at the elbow (cubital tunnel).', D: 'Median nerve is injured at the wrist (carpal tunnel).' },
      concept: 'Radial nerve anatomy', examTip: 'Mid-shaft humerus fracture = radial nerve palsy = wrist drop.',
    },
  },
  {
    dept: 'basic-medical-sciences', specialty: 'Anatomy', difficulty: 'intermediate',
    text: 'Which structure passes through the carpal tunnel along with the median nerve?',
    options: [
      { label: 'A', text: 'Flexor digitorum superficialis and profundus tendons', isCorrect: true },
      { label: 'B', text: 'Ulnar nerve', isCorrect: false },
      { label: 'C', text: 'Ulnar artery', isCorrect: false },
      { label: 'D', text: 'Extensor pollicis longus', isCorrect: false },
    ],
    explanation: {
      correctReason: 'The carpal tunnel contains the median nerve and the tendons of FDS, FDP, and FPL.',
      wrongReasons: { B: 'Ulnar nerve travels in Guyon\'s canal (superficial to the retinaculum).', C: 'Ulnar artery travels with the ulnar nerve.', D: 'EPL is in the dorsal (extensor) compartment.' },
      concept: 'Carpal tunnel contents', examTip: '4 tendons + median nerve (some count FDS as 4 slips → 9 tendons).',
    },
  },
  // Pharmacology
  {
    dept: 'basic-medical-sciences', specialty: 'Pharmacology', difficulty: 'intermediate',
    text: 'Aspirin\'s antiplatelet effect is mediated primarily by which mechanism?',
    options: [
      { label: 'A', text: 'Reversible inhibition of COX-1', isCorrect: false },
      { label: 'B', text: 'Irreversible acetylation of platelet COX-1', isCorrect: true },
      { label: 'C', text: 'Blockade of ADP receptors (P2Y12)', isCorrect: false },
      { label: 'D', text: 'Inhibition of vitamin K epoxide reductase', isCorrect: false },
    ],
    explanation: {
      correctReason: 'Aspirin irreversibly acetylates platelet COX-1, blocking thromboxane A2 synthesis for the platelet\'s lifespan (~10 days).',
      wrongReasons: { A: 'Aspirin is irreversible; reversible COX-1 inhibitors include ibuprofen.', C: 'P2Y12 blockade is characteristic of clopidogrel/ticagrelor.', D: 'Warfarin inhibits VKOR.' },
      concept: 'Antiplatelet pharmacology', examTip: 'Aspirin = irreversible COX-1 inhibition.',
    },
  },
];

async function seed() {
  const admin = await User.findOne({ email: 'admin@medquest.local' });
  if (!admin) {
    console.error('ERROR: admin@medquest.local not found. Create it first.');
    process.exit(1);
  }

  let created = 0, skipped = 0, failed = 0;

  for (let i = 0; i < SAMPLES.length; i += 1) {
    const s = SAMPLES[i];
    try {
      const dept = await Department.findOne({ slug: s.dept });
      if (!dept) { console.warn(`  [${i}] Department "${s.dept}" not found — skipping`); failed++; continue; }

      const spec = await Specialty.findOne({ department: dept._id, name: s.specialty });
      if (!spec) { console.warn(`  [${i}] Specialty "${s.specialty}" not found in ${s.dept} — skipping`); failed++; continue; }

      const fp = fingerprint({ text: s.text, options: s.options });
      const exists = await Question.findOne({ fingerprint: fp, status: 'published' });
      if (exists) { skipped++; continue; }

      await Question.create({
        department: dept._id,
        specialty: spec._id,
        text: s.text,
        type: 'single_best_answer',
        difficulty: s.difficulty,
        options: s.options,
        explanation: {
          correctReason: s.explanation.correctReason || '',
          wrongReasons: s.explanation.wrongReasons || {},
          concept: s.explanation.concept || '',
          clinicalRelevance: s.explanation.clinicalRelevance || '',
          examTip: s.explanation.examTip || '',
        },
        status: 'published',
        source: 'manual',
        createdBy: admin._id,
        fingerprint: fp,
        publishedAt: new Date(),
      });
      created++;
    } catch (err) {
      console.error(`  [${i}] Failed:`, err.message);
      failed++;
    }
  }

  console.log(`\nQuestions: created ${created}, skipped ${skipped}, failed ${failed}`);
}

(async () => {
  try {
    await connectDB();
    await seed();
    await closeDb();
    console.log('Seed complete.');
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
})();