'use strict';

/**
 * scripts/seedDepartments.js
 * ---------------------------------------------------------------------------
 * Seeds the medical taxonomy from the project spec.
 *
 * Usage:
 *   node scripts/seedDepartments.js
 *
 * Idempotent: existing departments are updated (name/description/order),
 * existing specialties are left untouched (so admin edits persist).
 * ---------------------------------------------------------------------------
 */

require('../config/app');
const { connectDB, closeDb } = require('../config/database');
const Department = require('../models/Department');
const Specialty = require('../models/Specialty');
const { slugify, uniqueSlug } = require('../utils/slugify');

const TAXONOMY = [
  {
    name: 'Basic Medical Sciences',
    description: 'Foundational sciences underpinning clinical practice.',
    icon: 'flask',
    specialties: [
      'Anatomy', 'Physiology', 'Biochemistry', 'Medical Microbiology',
      'Medical Parasitology', 'Pathology', 'Pharmacology', 'Immunology',
      'Histology', 'Embryology', 'Genetics', 'Neuroscience',
    ],
  },
  {
    name: 'Internal Medicine',
    description: 'Diagnosis and non-surgical management of adult disease.',
    icon: 'stethoscope',
    specialties: [
      'Cardiology', 'Respiratory Medicine', 'Gastroenterology', 'Hepatology',
      'Nephrology', 'Endocrinology', 'Neurology', 'Rheumatology',
      'Haematology', 'Infectious Diseases', 'Oncology', 'Dermatology',
      'Geriatric Medicine', 'Clinical Immunology', 'Emergency Medicine',
    ],
  },
  {
    name: 'Surgery',
    description: 'Operative and perioperative care across surgical specialties.',
    icon: 'scalpel',
    specialties: [
      'General Surgery', 'Cardiothoracic Surgery', 'Neurosurgery',
      'Orthopaedic Surgery', 'Plastic and Reconstructive Surgery', 'Urology',
      'Paediatric Surgery', 'Vascular Surgery', 'ENT Surgery',
      'Ophthalmic Surgery', 'Surgical Oncology', 'Trauma Surgery',
      'Burns and Wound Management', 'Anaesthesia',
    ],
  },
  {
    name: 'Obstetrics and Gynaecology',
    description: "Women's health, pregnancy, and reproductive medicine.",
    icon: 'baby',
    specialties: [
      'Obstetrics', 'Gynaecology', 'Maternal-Fetal Medicine',
      'Reproductive Medicine', 'Family Planning', 'Reproductive Endocrinology',
      'Obstetric Emergencies',
    ],
  },
  {
    name: 'Paediatrics',
    description: 'Health and disease of infants, children, and adolescents.',
    icon: 'child',
    specialties: [
      'Neonatology', 'General Paediatrics', 'Paediatric Cardiology',
      'Paediatric Neurology', 'Paediatric Infectious Diseases',
      'Child Development', 'Paediatric Emergency Medicine', 'Paediatric Nutrition',
    ],
  },
  {
    name: 'Other Clinical and Allied Disciplines',
    description: 'Cross-cutting clinical, public-health, and allied specialties.',
    icon: 'globe',
    specialties: [
      'Psychiatry', 'Radiology', 'Clinical Oncology', 'Family Medicine',
      'Community Medicine', 'Public Health', 'Preventive Medicine',
      'Occupational Medicine', 'Forensic Medicine',
      'Emergency and Critical Care', 'Palliative Medicine',
      'Clinical Nutrition', 'Medical Ethics', 'Evidence-Based Medicine',
      'Clinical Epidemiology', 'Laboratory Medicine',
    ],
  },
];

async function seed() {
  let deptCreated = 0;
  let deptUpdated = 0;
  let specCreated = 0;
  let specSkipped = 0;

  for (let i = 0; i < TAXONOMY.length; i += 1) {
    const entry = TAXONOMY[i];
    const existingDepts = await Department.find({}, 'slug').lean();
    const slug = uniqueSlug(slugify(entry.name), existingDepts.map((d) => d.slug));

    let dept = await Department.findOne({ name: entry.name });
    if (!dept) {
      dept = await Department.create({
        name: entry.name,
        slug,
        description: entry.description,
        icon: entry.icon,
        displayOrder: i,
      });
      deptCreated += 1;
    } else {
      dept.description = entry.description;
      dept.icon = entry.icon;
      dept.displayOrder = i;
      await dept.save();
      deptUpdated += 1;
    }

    // Specialties
    const existingSpecSlugs = (await Specialty.find({ department: dept._id }, 'slug').lean()).map((s) => s.slug);
    for (let j = 0; j < entry.specialties.length; j += 1) {
      const name = entry.specialties[j];
      const sSlug = uniqueSlug(slugify(name), existingSpecSlugs);
      const existing = await Specialty.findOne({ department: dept._id, name });
      if (!existing) {
        await Specialty.create({
          department: dept._id,
          name,
          slug: sSlug,
          displayOrder: j,
        });
        existingSpecSlugs.push(sSlug);
        specCreated += 1;
      } else {
        specSkipped += 1;
      }
    }
  }

  console.log(`Departments: created ${deptCreated}, updated ${deptUpdated}`);
  console.log(`Specialties: created ${specCreated}, skipped ${specSkipped}`);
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