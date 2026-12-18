export const MATERIAL_LABELS: Record<string, string> = {
  detailed_notes: 'Detailed notes',
  short_notes: 'Short notes',
  revision_notes: 'Revision notes',
  definitions: 'Definitions',
  important_questions: 'Important questions',
  qna: 'Question & answers',
  worksheet: 'Worksheet',
  formula_sheet: 'Formula sheet',
  diagram: 'Diagrams',
  pdf: 'PDF',
};

export const TEST_CATEGORY_LABELS: Record<string, string> = {
  topic: 'Topic test',
  chapter: 'Chapter test',
  subject: 'Subject test',
  full: 'Full syllabus',
  daily: 'Daily quiz',
  weekly: 'Weekly test',
  mock: 'Mock board exam',
  pyq: 'Previous year paper',
};

export const EXAM_TYPE_LABELS: Record<string, string> = {
  board: 'Board exam',
  sample: 'Sample paper',
  compartment: 'Compartment',
  practice: 'Practice paper',
  pre_board: 'Pre-board',
};

export const NEWS_CATEGORY_LABELS: Record<string, string> = {
  board_announcement: 'Announcement',
  exam_notification: 'Exam notification',
  date_sheet: 'Date sheet',
  result: 'Results',
  admit_card: 'Admit card',
  syllabus_update: 'Syllabus update',
  sample_paper_release: 'Sample papers',
  registration: 'Registration',
  circular: 'Circular',
  education_news: 'Education news',
};

export const QUESTION_TYPE_LABELS: Record<string, string> = {
  single: 'Single choice',
  multiple: 'Multiple correct',
  true_false: 'True / False',
  fill_blank: 'Fill in the blank',
  match: 'Match the following',
  short: 'Short answer',
  long: 'Long answer',
  numerical: 'Numerical',
};

export const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  under_review: 'Under review',
  verified: 'Verified',
  published: 'Published',
  archived: 'Archived',
};

export function formatDate(value?: string | Date | null, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-IN', opts);
}

export function formatDuration(sec?: number | null) {
  if (sec == null) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m ? `${m} min ${s ? `${s} s` : ''}`.trim() : `${s} s`;
}

export function formatBytes(n?: number) {
  if (!n) return '';
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;
}

/** Local date as YYYY-MM-DD. */
export function isoDay(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
