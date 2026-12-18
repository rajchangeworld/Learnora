/**
 * Declarative admin resources. Each entry drives the generic list and edit
 * pages; the backend validates everything again (lib/crud.ts + resources.ts).
 */
import { EXAM_TYPE_LABELS, MATERIAL_LABELS, NEWS_CATEGORY_LABELS, QUESTION_TYPE_LABELS, TEST_CATEGORY_LABELS } from '../../lib/format';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
type Opts = [string, string][];

export type FieldDef = { name: string; label: string; required?: boolean; hint?: string; wide?: boolean } & (
  | { type: 'text' | 'textarea' | 'markdown' | 'number' | 'date' | 'url' | 'boolean' }
  | { type: 'select'; options: Opts }
  | { type: 'multiselect'; options: Opts }
  | { type: 'classes' }
  | { type: 'ref' | 'refMulti'; resource: string; display: (r: Row) => string }
  | { type: 'file' | 'source' | 'verification' | 'question' | 'testQuestions' }
);

export interface Column {
  key: string;
  label: string;
  render?: (r: Row) => string;
}

export interface ResourceDef {
  name: string;
  label: string;
  singular: string;
  group: 'Education' | 'Content' | 'Exams' | 'News';
  workflow: boolean;
  /** Permission needed to create/edit (matches backend). */
  write: string;
  columns: Column[];
  fields: FieldDef[];
  filters?: { name: string; label: string; options: Opts }[];
  defaults?: Row;
}

const entries = (o: Record<string, string>): Opts => Object.entries(o);
const CLASSES: Opts = Array.from({ length: 12 }, (_, i) => [String(i + 1), `Class ${i + 1}`]);
const STREAMS: Opts = [
  ['science', 'Science'],
  ['commerce', 'Commerce'],
  ['humanities', 'Humanities / Arts'],
];
const ACCESS: Opts = [
  ['free', 'Free'],
  ['premium', 'Premium'],
];

export const L = {
  board: (r: Row) => r?.abbreviation ?? r?.name ?? '',
  jurisdiction: (r: Row) => (r ? `${r.name} (${r.code})` : ''),
  medium: (r: Row) => r?.name ?? '',
  session: (r: Row) => (r ? `${r.label}${r.board?.abbreviation ? ` · ${r.board.abbreviation}` : ''}` : ''),
  subject: (r: Row) => (r ? `${r.name}${r.classLevel ? ` · Class ${r.classLevel}` : ''}${r.board?.abbreviation ? ` · ${r.board.abbreviation}` : ''}` : ''),
  syllabus: (r: Row) => r?.title ?? '',
  title: (r: Row) => r?.title ?? '',
  question: (r: Row) => String(r?.stem ?? '').slice(0, 90),
};

export const RESOURCES: ResourceDef[] = [
  {
    name: 'boards',
    label: 'Boards',
    singular: 'board',
    group: 'Education',
    workflow: false,
    write: 'boards:manage',
    columns: [
      { key: 'abbreviation', label: 'Abbr.' },
      { key: 'name', label: 'Name' },
      { key: 'category', label: 'Type' },
      { key: 'jurisdiction', label: 'State', render: (r) => r.jurisdiction?.name ?? '' },
      { key: 'availability', label: 'Availability' },
      { key: 'verification', label: 'Verified', render: (r) => r.verification?.status ?? 'pending' },
    ],
    filters: [{ name: 'category', label: 'Type', options: [['central', 'National'], ['state', 'State'], ['other', 'Other']] }],
    defaults: { availability: 'coming_soon', category: 'state', classes: [], mediums: [], streams: [], sortOrder: 100 },
    fields: [
      { name: 'name', label: 'Board name', type: 'text', required: true, wide: true },
      { name: 'abbreviation', label: 'Abbreviation', type: 'text', required: true },
      { name: 'slug', label: 'URL slug', type: 'text', required: true, hint: 'lowercase-with-dashes, e.g. msbshse' },
      { name: 'category', label: 'Type', type: 'select', options: [['central', 'National'], ['state', 'State board'], ['other', 'Other']] },
      { name: 'jurisdiction', label: 'State / jurisdiction', type: 'ref', resource: 'jurisdictions', display: L.jurisdiction, required: true },
      { name: 'officialWebsite', label: 'Official website', type: 'url' },
      { name: 'availability', label: 'Availability', type: 'select', options: [['coming_soon', 'Coming soon'], ['live', 'Live'], ['hidden', 'Hidden']] },
      { name: 'classes', label: 'Classes offered', type: 'classes', wide: true },
      { name: 'mediums', label: 'Mediums', type: 'refMulti', resource: 'mediums', display: L.medium, wide: true },
      { name: 'streams', label: 'Streams (11–12)', type: 'multiselect', options: STREAMS, wide: true },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
      { name: 'examPattern', label: 'Exam pattern notes', type: 'textarea', wide: true },
      { name: 'verification', label: 'Verification', type: 'verification', wide: true },
      { name: 'sortOrder', label: 'Sort order', type: 'number' },
    ],
  },
  {
    name: 'jurisdictions',
    label: 'States & UTs',
    singular: 'state',
    group: 'Education',
    workflow: false,
    write: 'boards:manage',
    columns: [
      { key: 'name', label: 'Name' },
      { key: 'code', label: 'Code' },
      { key: 'type', label: 'Type' },
    ],
    defaults: { type: 'state', isActive: true },
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'code', label: 'Code', type: 'text', required: true },
      { name: 'slug', label: 'Slug', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: [['state', 'State'], ['union_territory', 'Union territory'], ['national', 'National']] },
      { name: 'isActive', label: 'Active', type: 'boolean' },
    ],
  },
  {
    name: 'mediums',
    label: 'Languages',
    singular: 'language',
    group: 'Education',
    workflow: false,
    write: 'boards:manage',
    columns: [
      { key: 'name', label: 'Name' },
      { key: 'nativeName', label: 'Native' },
      { key: 'code', label: 'Code' },
    ],
    defaults: { isActive: true },
    fields: [
      { name: 'name', label: 'Name (English)', type: 'text', required: true },
      { name: 'nativeName', label: 'Native name', type: 'text' },
      { name: 'code', label: 'ISO code', type: 'text', required: true, hint: 'e.g. hi, mr, ta' },
      { name: 'script', label: 'Script', type: 'text' },
      { name: 'isActive', label: 'Active', type: 'boolean' },
    ],
  },
  {
    name: 'sessions',
    label: 'Academic sessions',
    singular: 'session',
    group: 'Education',
    workflow: false,
    write: 'boards:manage',
    columns: [
      { key: 'label', label: 'Session' },
      { key: 'board', label: 'Board', render: (r) => r.board?.abbreviation ?? '' },
      { key: 'isCurrent', label: 'Current', render: (r) => (r.isCurrent ? 'Yes' : '') },
    ],
    fields: [
      { name: 'board', label: 'Board', type: 'ref', resource: 'boards', display: L.board, required: true },
      { name: 'label', label: 'Session', type: 'text', required: true, hint: 'e.g. 2026-27' },
      { name: 'startDate', label: 'Starts', type: 'date' },
      { name: 'endDate', label: 'Ends', type: 'date' },
      { name: 'isCurrent', label: 'Current session', type: 'boolean' },
    ],
  },
  {
    name: 'subjects',
    label: 'Subjects',
    singular: 'subject',
    group: 'Education',
    workflow: false,
    write: 'boards:manage',
    columns: [
      { key: 'name', label: 'Subject' },
      { key: 'code', label: 'Code' },
      { key: 'classLevel', label: 'Class' },
      { key: 'board', label: 'Board', render: (r) => r.board?.abbreviation ?? '' },
    ],
    filters: [{ name: 'classLevel', label: 'Class', options: CLASSES }],
    defaults: { streams: [], isElective: false, sortOrder: 100 },
    fields: [
      { name: 'board', label: 'Board', type: 'ref', resource: 'boards', display: L.board, required: true },
      { name: 'classLevel', label: 'Class', type: 'select', options: CLASSES, required: true },
      { name: 'name', label: 'Subject name', type: 'text', required: true },
      { name: 'code', label: 'Code', type: 'text', required: true, hint: 'Unique per board and class, e.g. SCI' },
      { name: 'streams', label: 'Streams (leave empty for all)', type: 'multiselect', options: STREAMS, wide: true },
      { name: 'isElective', label: 'Elective', type: 'boolean' },
      { name: 'sortOrder', label: 'Sort order', type: 'number' },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
    ],
  },
  {
    name: 'syllabi',
    label: 'Syllabus versions',
    singular: 'syllabus',
    group: 'Education',
    workflow: true,
    write: 'content:create',
    columns: [
      { key: 'title', label: 'Title' },
      { key: 'subject', label: 'Subject', render: (r) => L.subject(r.subject) },
      { key: 'session', label: 'Session', render: (r) => r.session?.label ?? '' },
      { key: 'medium', label: 'Medium', render: (r) => r.medium?.name ?? '' },
    ],
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, wide: true },
      { name: 'subject', label: 'Subject', type: 'ref', resource: 'subjects', display: L.subject, required: true },
      { name: 'session', label: 'Session', type: 'ref', resource: 'sessions', display: L.session, required: true },
      { name: 'medium', label: 'Medium', type: 'ref', resource: 'mediums', display: L.medium, required: true },
      { name: 'sourceUrl', label: 'Official syllabus link', type: 'url', wide: true },
      { name: 'notes', label: 'Notes', type: 'textarea', wide: true },
      { name: 'source', label: 'Source', type: 'source', wide: true },
    ],
  },
  {
    name: 'units',
    label: 'Units',
    singular: 'unit',
    group: 'Education',
    workflow: false,
    write: 'content:create',
    columns: [
      { key: 'order', label: '#' },
      { key: 'title', label: 'Unit' },
    ],
    defaults: { order: 1 },
    fields: [
      { name: 'syllabusVersion', label: 'Syllabus', type: 'ref', resource: 'syllabi', display: L.syllabus, required: true, wide: true },
      { name: 'title', label: 'Unit title', type: 'text', required: true },
      { name: 'order', label: 'Order', type: 'number' },
    ],
  },
  {
    name: 'chapters',
    label: 'Chapters',
    singular: 'chapter',
    group: 'Education',
    workflow: true,
    write: 'content:create',
    columns: [
      { key: 'order', label: '#' },
      { key: 'title', label: 'Chapter' },
      { key: 'syllabusVersion', label: 'Syllabus', render: (r) => r.syllabusVersion?.title ?? '' },
    ],
    defaults: { order: 1 },
    fields: [
      { name: 'syllabusVersion', label: 'Syllabus', type: 'ref', resource: 'syllabi', display: L.syllabus, required: true, wide: true },
      { name: 'unit', label: 'Unit', type: 'ref', resource: 'units', display: L.title },
      { name: 'order', label: 'Order', type: 'number' },
      { name: 'title', label: 'Chapter title', type: 'text', required: true, wide: true },
      { name: 'slug', label: 'Slug', type: 'text', hint: 'Leave empty to generate from the title' },
      { name: 'summary', label: 'Summary', type: 'textarea', wide: true },
    ],
  },
  {
    name: 'topics',
    label: 'Topics',
    singular: 'topic',
    group: 'Education',
    workflow: false,
    write: 'content:create',
    columns: [
      { key: 'order', label: '#' },
      { key: 'title', label: 'Topic' },
    ],
    defaults: { order: 1 },
    fields: [
      { name: 'chapter', label: 'Chapter', type: 'ref', resource: 'chapters', display: L.title, required: true, wide: true },
      { name: 'title', label: 'Topic', type: 'text', required: true },
      { name: 'order', label: 'Order', type: 'number' },
    ],
  },
  {
    name: 'materials',
    label: 'Notes & PDFs',
    singular: 'study material',
    group: 'Content',
    workflow: true,
    write: 'content:create',
    columns: [
      { key: 'title', label: 'Title' },
      { key: 'kind', label: 'Kind', render: (r) => MATERIAL_LABELS[r.kind] ?? r.kind },
      { key: 'chapter', label: 'Chapter', render: (r) => r.chapter?.title ?? '' },
    ],
    filters: [{ name: 'kind', label: 'Kind', options: entries(MATERIAL_LABELS) }],
    defaults: { kind: 'detailed_notes', access: 'free', source: { kind: 'original', name: 'Learnora Editorial', license: 'original', isSample: false } },
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, wide: true },
      { name: 'kind', label: 'Kind', type: 'select', options: entries(MATERIAL_LABELS) },
      { name: 'access', label: 'Access', type: 'select', options: ACCESS },
      { name: 'chapter', label: 'Chapter', type: 'ref', resource: 'chapters', display: L.title, required: true },
      { name: 'topic', label: 'Topic', type: 'ref', resource: 'topics', display: L.title },
      { name: 'body', label: 'Content (Markdown)', type: 'markdown', wide: true, hint: 'Headings (##), lists, tables, **bold**, images ![alt](url)' },
      { name: 'file', label: 'PDF / image', type: 'file', wide: true },
      { name: 'source', label: 'Source & licence', type: 'source', wide: true },
    ],
  },
  {
    name: 'videos',
    label: 'Videos',
    singular: 'video',
    group: 'Content',
    workflow: true,
    write: 'content:create',
    columns: [
      { key: 'title', label: 'Title' },
      { key: 'chapter', label: 'Chapter', render: (r) => r.chapter?.title ?? '' },
    ],
    defaults: { access: 'free', source: { kind: 'licensed', name: '', license: 'licensed', isSample: false } },
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, wide: true },
      { name: 'youtubeId', label: 'YouTube link or id', type: 'text', required: true, wide: true },
      { name: 'playlistId', label: 'Playlist id', type: 'text' },
      { name: 'durationMinutes', label: 'Duration (min)', type: 'number' },
      { name: 'subject', label: 'Subject', type: 'ref', resource: 'subjects', display: L.subject },
      { name: 'chapter', label: 'Chapter', type: 'ref', resource: 'chapters', display: L.title },
      { name: 'topic', label: 'Topic', type: 'ref', resource: 'topics', display: L.title },
      { name: 'medium', label: 'Language', type: 'ref', resource: 'mediums', display: L.medium },
      { name: 'access', label: 'Access', type: 'select', options: ACCESS },
      { name: 'thumbnail', label: 'Custom thumbnail URL', type: 'url' },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
      { name: 'source', label: 'Source & licence', type: 'source', wide: true },
    ],
  },
  {
    name: 'papers',
    label: 'Question papers',
    singular: 'paper',
    group: 'Content',
    workflow: true,
    write: 'content:create',
    columns: [
      { key: 'title', label: 'Title' },
      { key: 'year', label: 'Year' },
      { key: 'board', label: 'Board', render: (r) => r.board?.abbreviation ?? '' },
      { key: 'classLevel', label: 'Class' },
      { key: 'examType', label: 'Type', render: (r) => EXAM_TYPE_LABELS[r.examType] ?? r.examType },
    ],
    filters: [{ name: 'examType', label: 'Type', options: entries(EXAM_TYPE_LABELS) }],
    defaults: { examType: 'board', access: 'free', isOfficial: false, year: new Date().getFullYear(), source: { kind: 'official', name: '', license: 'official_public', isSample: false } },
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, wide: true },
      { name: 'board', label: 'Board', type: 'ref', resource: 'boards', display: L.board, required: true },
      { name: 'jurisdiction', label: 'State', type: 'ref', resource: 'jurisdictions', display: L.jurisdiction },
      { name: 'classLevel', label: 'Class', type: 'select', options: CLASSES, required: true },
      { name: 'subject', label: 'Subject', type: 'ref', resource: 'subjects', display: L.subject },
      { name: 'year', label: 'Year', type: 'number', required: true },
      { name: 'examType', label: 'Exam type', type: 'select', options: entries(EXAM_TYPE_LABELS) },
      { name: 'medium', label: 'Language', type: 'ref', resource: 'mediums', display: L.medium },
      { name: 'access', label: 'Access', type: 'select', options: ACCESS },
      { name: 'file', label: 'Question paper PDF', type: 'file', wide: true },
      { name: 'externalUrl', label: 'Or link to the official site', type: 'url', wide: true },
      { name: 'answerKeyFile', label: 'Answer key', type: 'file', wide: true },
      { name: 'solutionFile', label: 'Detailed solutions', type: 'file', wide: true },
      { name: 'markingSchemeFile', label: 'Marking scheme', type: 'file', wide: true },
      { name: 'isOfficial', label: 'Official board paper (source is the board itself)', type: 'boolean', wide: true },
      { name: 'lastVerifiedAt', label: 'Last verified on', type: 'date' },
      { name: 'source', label: 'Source & licence', type: 'source', wide: true },
    ],
  },
  {
    name: 'questions',
    label: 'Question bank',
    singular: 'question',
    group: 'Exams',
    workflow: true,
    write: 'content:create',
    columns: [
      { key: 'stem', label: 'Question', render: (r) => L.question(r) },
      { key: 'type', label: 'Type', render: (r) => QUESTION_TYPE_LABELS[r.type] ?? r.type },
      { key: 'marks', label: 'Marks' },
      { key: 'chapter', label: 'Chapter', render: (r) => r.chapter?.title ?? '' },
    ],
    filters: [
      { name: 'type', label: 'Type', options: entries(QUESTION_TYPE_LABELS) },
      { name: 'difficulty', label: 'Difficulty', options: [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']] },
    ],
    defaults: { type: 'single', options: [{ id: 'a', text: '' }, { id: 'b', text: '' }], matchOptions: [], marks: 1, negativeMarks: 0, difficulty: 'medium', isImportant: false, tags: [], source: { kind: 'original', name: 'Learnora Editorial', license: 'original', isSample: false } },
    fields: [
      { name: 'question', label: 'Question', type: 'question', wide: true },
      { name: 'explanation', label: 'Explanation (shown after submission)', type: 'markdown', wide: true },
      { name: 'marks', label: 'Marks', type: 'number' },
      { name: 'negativeMarks', label: 'Negative marks', type: 'number' },
      { name: 'difficulty', label: 'Difficulty', type: 'select', options: [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']] },
      { name: 'isImportant', label: 'Show in “Important questions” (practice only — don’t use in tests)', type: 'boolean', wide: true },
      { name: 'subject', label: 'Subject', type: 'ref', resource: 'subjects', display: L.subject },
      { name: 'chapter', label: 'Chapter', type: 'ref', resource: 'chapters', display: L.title },
      { name: 'topic', label: 'Topic', type: 'ref', resource: 'topics', display: L.title },
      { name: 'source', label: 'Source & licence', type: 'source', wide: true },
    ],
  },
  {
    name: 'tests',
    label: 'Tests',
    singular: 'test',
    group: 'Exams',
    workflow: true,
    write: 'content:create',
    columns: [
      { key: 'title', label: 'Title' },
      { key: 'category', label: 'Type', render: (r) => TEST_CATEGORY_LABELS[r.category] ?? r.category },
      { key: 'questions', label: 'Qs', render: (r) => String(r.questions?.length ?? 0) },
      { key: 'durationMinutes', label: 'Minutes' },
    ],
    filters: [{ name: 'category', label: 'Type', options: entries(TEST_CATEGORY_LABELS) }],
    defaults: { category: 'chapter', durationMinutes: 30, maxAttempts: 0, shuffleQuestions: false, access: 'free', questions: [] },
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, wide: true },
      { name: 'category', label: 'Type', type: 'select', options: entries(TEST_CATEGORY_LABELS) },
      { name: 'durationMinutes', label: 'Duration (minutes)', type: 'number', required: true },
      { name: 'board', label: 'Board', type: 'ref', resource: 'boards', display: L.board },
      { name: 'classLevel', label: 'Class', type: 'select', options: CLASSES },
      { name: 'subject', label: 'Subject', type: 'ref', resource: 'subjects', display: L.subject },
      { name: 'chapter', label: 'Chapter', type: 'ref', resource: 'chapters', display: L.title },
      { name: 'scheduledDate', label: 'Quiz date (daily quizzes)', type: 'date' },
      { name: 'maxAttempts', label: 'Max attempts (0 = unlimited)', type: 'number' },
      { name: 'availableFrom', label: 'Opens', type: 'date' },
      { name: 'availableUntil', label: 'Closes', type: 'date' },
      { name: 'access', label: 'Access', type: 'select', options: ACCESS },
      { name: 'shuffleQuestions', label: 'Shuffle question order', type: 'boolean' },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
      { name: 'instructions', label: 'Instructions', type: 'markdown', wide: true },
      { name: 'questions', label: 'Questions', type: 'testQuestions', wide: true },
    ],
  },
  {
    name: 'announcements',
    label: 'Board news',
    singular: 'announcement',
    group: 'News',
    workflow: true,
    write: 'content:create',
    columns: [
      { key: 'title', label: 'Title' },
      { key: 'board', label: 'Board', render: (r) => r.board?.abbreviation ?? 'All' },
      { key: 'category', label: 'Category', render: (r) => NEWS_CATEGORY_LABELS[r.category] ?? r.category },
      { key: 'verification', label: 'Checked', render: (r) => r.verification?.status ?? 'pending' },
    ],
    filters: [{ name: 'category', label: 'Category', options: entries(NEWS_CATEGORY_LABELS) }],
    defaults: { category: 'board_announcement', verification: { status: 'pending' } },
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, wide: true },
      { name: 'board', label: 'Board', type: 'ref', resource: 'boards', display: L.board },
      { name: 'category', label: 'Category', type: 'select', options: entries(NEWS_CATEGORY_LABELS) },
      { name: 'publishedAt', label: 'Notice date', type: 'date' },
      { name: 'officialUrl', label: 'Official notice URL', type: 'url', required: true, wide: true, hint: 'Must be the board’s own website' },
      { name: 'attachmentUrl', label: 'Official PDF URL', type: 'url', wide: true },
      { name: 'summary', label: 'Summary (in your own words — don’t copy the notice)', type: 'textarea', required: true, wide: true },
      { name: 'verification', label: 'Checked against the official site?', type: 'verification', wide: true },
    ],
  },
];

export const RESOURCE_BY_NAME = new Map(RESOURCES.map((r) => [r.name, r]));
