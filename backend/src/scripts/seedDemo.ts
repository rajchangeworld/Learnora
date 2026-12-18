/**
 * SAMPLE content for local development and demos — never for production.
 *
 *   npm run seed:demo            add sample CBSE Class 10 Science content
 *   npm run seed:demo -- --remove   delete everything this script created
 *
 * Every item is marked source.kind = "sample" and source.isSample = true, so the
 * UI labels it "Sample content". It contains no board papers and no news,
 * because those must always come from official sources.
 */
import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { StudyMaterial, Video } from '../modules/content/content.models.js';
import { AcademicSession } from '../modules/education/academicSession.model.js';
import { Board } from '../modules/education/board.model.js';
import { Medium } from '../modules/education/medium.model.js';
import { Subject } from '../modules/education/subject.model.js';
import { Chapter, SyllabusVersion, Topic, Unit } from '../modules/education/syllabus.model.js';
import { Question, Test } from '../modules/exams/exam.models.js';
import { istDay } from '../modules/exams/grading.js';
import { sessionLabelFor } from '../modules/users/academicSession.js';
import { recomputeChapterStats } from '../shared/hierarchy.js';
import { seedReferenceData } from './seedReferenceData.js';

const SAMPLE = { kind: 'sample', name: 'Learnora sample content', license: 'original', isSample: true } as const;
const PUB = { status: 'published', version: 1, publishedAt: new Date(), verifiedAt: new Date() } as const;
const TAG = 'learnora-demo';

async function remove() {
  const subj = await Subject.findOne({ code: 'DEMO-SCI' }).lean();
  const svs = subj ? await SyllabusVersion.find({ subject: subj._id }).select('_id').lean() : [];
  const chapters = await Chapter.find({ syllabusVersion: { $in: svs.map((s) => s._id) } }).select('_id').lean();
  const ids = chapters.map((c) => c._id);
  await Promise.all([
    StudyMaterial.deleteMany({ 'source.isSample': true }),
    Video.deleteMany({ 'source.isSample': true }),
    Question.deleteMany({ 'source.isSample': true }),
    Test.deleteMany({ description: { $regex: TAG } }),
    Topic.deleteMany({ chapter: { $in: ids } }),
    Chapter.deleteMany({ _id: { $in: ids } }),
    Unit.deleteMany({ syllabusVersion: { $in: svs.map((s) => s._id) } }),
    SyllabusVersion.deleteMany({ _id: { $in: svs.map((s) => s._id) } }),
  ]);
  if (subj) await Subject.deleteOne({ _id: subj._id });
  console.log('✔ Sample content removed.');
}

async function seed() {
  await seedReferenceData();
  const board = await Board.findOne({ slug: 'cbse' }).lean();
  const en = await Medium.findOne({ code: 'en' }).lean();
  if (!board || !en) throw new Error('Run npm run seed first');
  if (await Subject.exists({ code: 'DEMO-SCI' })) {
    console.log('Sample content already exists. Use --remove first to recreate it.');
    return;
  }

  const label = sessionLabelFor(new Date());
  const session = await AcademicSession.findOneAndUpdate({ board: board._id, label }, { $setOnInsert: { isCurrent: true } }, { upsert: true, new: true });
  const subject = await Subject.create({ board: board._id, classLevel: 10, name: 'Science (Sample)', code: 'DEMO-SCI', description: 'Sample subject for trying Learnora locally.' });
  const sv = await SyllabusVersion.create({ subject: subject._id, session: session._id, medium: en._id, title: `Sample syllabus ${label}`, source: SAMPLE, workflow: PUB });
  const unit = await Unit.create({ syllabusVersion: sv._id, title: 'Chemical Substances', order: 1 });

  const ch1 = await Chapter.create({ syllabusVersion: sv._id, unit: unit._id, title: 'Chemical Reactions and Equations', slug: 'chemical-reactions-and-equations', order: 1, summary: 'What a chemical reaction is, how to write and balance equations, and the main types of reactions.', workflow: PUB });
  const ch2 = await Chapter.create({ syllabusVersion: sv._id, unit: unit._id, title: 'Acids, Bases and Salts', slug: 'acids-bases-and-salts', order: 2, summary: 'Properties of acids and bases, the pH scale and common salts.', workflow: PUB });
  const [t1, t2] = await Topic.insertMany([
    { chapter: ch1._id, title: 'Writing and balancing equations', order: 1 },
    { chapter: ch1._id, title: 'Types of chemical reactions', order: 2 },
  ]);
  const [t3] = await Topic.insertMany([{ chapter: ch2._id, title: 'The pH scale', order: 1 }]);

  await StudyMaterial.insertMany([
    {
      kind: 'detailed_notes', chapter: ch1._id, title: 'Chemical Reactions — Notes', source: SAMPLE, workflow: PUB,
      body: `## What is a chemical reaction?\n\nA **chemical reaction** turns one or more substances (*reactants*) into new substances (*products*) with different properties.\n\nSigns that a reaction has happened:\n\n- a change in colour\n- a gas is given off\n- a change in temperature\n- a solid (*precipitate*) forms\n\n## Balanced equations\n\nAtoms are neither created nor destroyed, so both sides of an equation must have the same number of each atom.\n\n| Unbalanced | Balanced |\n|---|---|\n| H₂ + O₂ → H₂O | 2H₂ + O₂ → 2H₂O |\n\n## Types of reactions\n\n1. **Combination** — two substances form one: CaO + H₂O → Ca(OH)₂\n2. **Decomposition** — one substance breaks down: 2H₂O → 2H₂ + O₂ (electrolysis)\n3. **Displacement** — a more reactive element displaces a less reactive one: Fe + CuSO₄ → FeSO₄ + Cu\n4. **Double displacement** — ions are exchanged: Na₂SO₄ + BaCl₂ → BaSO₄ + 2NaCl\n5. **Redox** — oxidation and reduction happen together.`,
    },
    { kind: 'revision_notes', chapter: ch1._id, title: 'Quick Revision', source: SAMPLE, workflow: PUB, body: `- Reactants → products\n- Balance atoms, not molecules\n- Oxidation: gain of oxygen / loss of hydrogen\n- Reduction: loss of oxygen / gain of hydrogen` },
    { kind: 'definitions', chapter: ch2._id, title: 'Key Definitions', source: SAMPLE, workflow: PUB, body: `**Acid** — a substance that gives H⁺ ions in water.\n\n**Base** — a substance that gives OH⁻ ions in water.\n\n**pH** — a scale from 0 to 14 measuring how acidic or basic a solution is. 7 is neutral; below 7 is acidic; above 7 is basic.` },
  ]);

  const qs = await Question.insertMany([
    { type: 'single', stem: 'Which of these is a decomposition reaction?', options: [{ id: 'a', text: 'CaO + H₂O → Ca(OH)₂' }, { id: 'b', text: '2H₂O → 2H₂ + O₂' }, { id: 'c', text: 'Fe + CuSO₄ → FeSO₄ + Cu' }, { id: 'd', text: 'NaOH + HCl → NaCl + H₂O' }], answer: 'b', explanation: 'One substance (water) breaks down into two simpler substances.', marks: 1, chapter: ch1._id, topic: t2!._id, subject: subject._id, isImportant: true, source: SAMPLE, workflow: PUB },
    { type: 'true_false', stem: 'In a balanced equation, the number of atoms of each element is the same on both sides.', answer: true, explanation: 'Mass is conserved, so atoms are conserved.', marks: 1, chapter: ch1._id, topic: t1!._id, subject: subject._id, isImportant: true, source: SAMPLE, workflow: PUB },
    { type: 'multiple', stem: 'Which of these can show that a chemical reaction has taken place?', options: [{ id: 'a', text: 'Change in colour' }, { id: 'b', text: 'Evolution of a gas' }, { id: 'c', text: 'Change in the container’s shape' }, { id: 'd', text: 'Change in temperature' }], answer: ['a', 'b', 'd'], explanation: 'Colour change, gas evolution and temperature change are signs of a reaction.', marks: 2, negativeMarks: 0.5, chapter: ch1._id, topic: t2!._id, subject: subject._id, source: SAMPLE, workflow: PUB },
    { type: 'fill_blank', stem: 'A solution with pH 7 is called ______.', answer: ['neutral'], explanation: 'pH 7 is neutral.', marks: 1, chapter: ch2._id, topic: t3!._id, subject: subject._id, source: SAMPLE, workflow: PUB },
    { type: 'numerical', stem: 'How many molecules of H₂ are needed in the balanced equation __H₂ + O₂ → 2H₂O?', answer: { value: 2, tolerance: 0 }, explanation: '2H₂ + O₂ → 2H₂O', marks: 1, chapter: ch1._id, topic: t1!._id, subject: subject._id, source: SAMPLE, workflow: PUB },
    { type: 'match', stem: 'Match each reaction with its type.', options: [{ id: 'a', text: 'CaO + H₂O → Ca(OH)₂' }, { id: 'b', text: 'Fe + CuSO₄ → FeSO₄ + Cu' }], matchOptions: [{ id: '1', text: 'Displacement' }, { id: '2', text: 'Combination' }], answer: { a: '2', b: '1' }, explanation: 'Two substances combine in the first; iron displaces copper in the second.', marks: 2, chapter: ch1._id, topic: t2!._id, subject: subject._id, source: SAMPLE, workflow: PUB },
    { type: 'short', stem: 'Why should a magnesium ribbon be cleaned before burning it in air?', answer: 'To remove the layer of magnesium oxide so the metal burns properly.', explanation: 'The oxide layer prevents the reaction.', marks: 2, chapter: ch1._id, topic: t2!._id, subject: subject._id, source: SAMPLE, workflow: PUB },
  ]);

  await Test.create({
    title: 'Chemical Reactions — Chapter Test (Sample)', description: `Sample test for local development (${TAG}).`,
    instructions: 'Answer all questions. The multiple-correct question has negative marking.',
    category: 'chapter', board: board._id, classLevel: 10, subject: subject._id, chapter: ch1._id,
    questions: qs.map((q) => ({ question: q._id })), durationMinutes: 15, workflow: PUB,
  });
  await Test.create({
    title: `Daily Quiz ${istDay()} (Sample)`, description: `Sample daily quiz (${TAG}).`, category: 'daily', scheduledDate: istDay(),
    board: board._id, classLevel: 10, questions: qs.slice(0, 3).map((q) => ({ question: q._id })), durationMinutes: 5, workflow: PUB,
  });
  await Promise.all([recomputeChapterStats(ch1._id), recomputeChapterStats(ch2._id)]);

  console.log(`✔ Sample content added: CBSE · Class 10 · English · ${label} · "Science (Sample)".`);
  console.log('  To see it, onboard a student with CBSE, Class 10, English medium and session', label);
}

async function main() {
  if (env.NODE_ENV === 'production') {
    console.error('Refusing to add sample content in production.');
    process.exit(1);
  }
  await connectDatabase(env.MONGODB_URI);
  if (process.argv.includes('--remove')) await remove();
  else await seed();
  await disconnectDatabase();
}
main().catch(async (e) => {
  console.error(e);
  await disconnectDatabase().catch(() => undefined);
  process.exit(1);
});
