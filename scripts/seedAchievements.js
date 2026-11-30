'use strict';

/**
 * scripts/seedAchievements.js
 * Idempotent — creates/updates each achievement by key.
 */

require('../config/app');
const { connectDB, closeDb } = require('../config/database');
const Achievement = require('../models/Achievement');

const ACHIEVEMENTS = [
  { key: 'first_exam', name: 'First Steps', description: 'Complete your first examination', icon: 'footprint', category: 'milestone', xpReward: 10, criteria: 'Complete 1 exam' },
  { key: 'five_exams', name: 'Getting Started', description: 'Complete 5 examinations', icon: 'repeat', category: 'milestone', xpReward: 25, criteria: 'Complete 5 exams' },
  { key: 'twentyfive_exams', name: 'Dedicated Learner', description: 'Complete 25 examinations', icon: 'book-open', category: 'milestone', xpReward: 100, criteria: 'Complete 25 exams' },
  { key: 'first_pass', name: 'First Victory', description: 'Pass your first examination', icon: 'check-circle', category: 'performance', xpReward: 20, criteria: 'Pass 1 exam' },
  { key: 'perfect_score', name: 'Perfectionist', description: 'Score 100% on an examination', icon: 'star', category: 'performance', xpReward: 150, criteria: 'Score 100% on any exam' },
  { key: 'distinction', name: 'High Distinction', description: 'Earn a distinction grade (85%+)', icon: 'award', category: 'performance', xpReward: 75, criteria: 'Score 85%+ on any exam' },
  { key: 'streak_3', name: 'Three in a Row', description: 'Maintain a 3-day study streak', icon: 'zap', category: 'consistency', xpReward: 15, criteria: '3-day activity streak' },
  { key: 'streak_7', name: 'Week Warrior', description: 'Maintain a 7-day study streak', icon: 'flame', category: 'consistency', xpReward: 50, criteria: '7-day activity streak' },
  { key: 'streak_30', name: 'Monthly Master', description: 'Maintain a 30-day study streak', icon: 'trophy', category: 'consistency', xpReward: 300, criteria: '30-day activity streak' },
  { key: 'first_certificate', name: 'Certified', description: 'Earn your first certificate', icon: 'certificate', category: 'special', xpReward: 25, criteria: 'Earn 1 certificate' },
  { key: 'ten_certificates', name: 'Certified Ten Times', description: 'Earn 10 certificates', icon: 'stack', category: 'special', xpReward: 200, criteria: 'Earn 10 certificates' },
  { key: 'hundred_questions', name: 'Century', description: 'Answer 100 questions correctly', icon: 'target', category: 'milestone', xpReward: 100, criteria: '100 correct answers total' },
];

async function seed() {
  let created = 0, updated = 0;
  for (const a of ACHIEVEMENTS) {
    const existing = await Achievement.findOne({ key: a.key });
    if (!existing) {
      await Achievement.create(a);
      created += 1;
    } else {
      existing.name = a.name;
      existing.description = a.description;
      existing.icon = a.icon;
      existing.category = a.category;
      existing.xpReward = a.xpReward;
      existing.criteria = a.criteria;
      await existing.save();
      updated += 1;
    }
  }
  console.log(`Achievements: created ${created}, updated ${updated}`);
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