/**
 * CSV bulk import for subjects, chapters (with topics) and questions.
 * Every row is validated with the same schema and rules as the admin form;
 * imported content always starts as a draft. Use dryRun to preview.
 */
import { ApiError } from '../../lib/ApiError.js';
import { csvToObjects } from '../../lib/csv.js';
import { Board } from '../education/board.model.js';
import { Topic } from '../education/syllabus.model.js';
import { RESOURCE_MAP } from './resources.js';
import { AdminActivity } from './admin.models.js';

export const IMPORTABLE = ['subjects', 'chapters', 'questions'] as const;
export type Importable = (typeof IMPORTABLE)[number];

export const IMPORT_TEMPLATES: Record<Importable, string> = {
  subjects: 'board,classLevel,name,code,streams,isElective,description\ncbse,10,Science,SCI,,false,',
  chapters: 'syllabusVersion,order,title,summary,topics\n<syllabus id>,1,Chemical Reactions and Equations,,Types of reactions|Balancing equations',
  questions:
    'type,stem,options,answer,explanation,marks,negativeMarks,difficulty,chapter,subject,topic,isImportant,tags,sourceKind,sourceName,sourceUrl,license\n' +
    'single,What is 2 + 2?,a=3|b=4|c=5,b,Basic addition,1,0,easy,<chapter id>,,,false,arithmetic,original,Learnora Editorial,,original',
};

const bool = (v: string) => /^(true|yes|1)$/i.test(v);
const list = (v: string) => (v ? v.split('|').map((s) => s.trim()).filter(Boolean) : []);
const blankToUndef = (v: string) => (v === '' ? undefined : v);

function parseOptions(v: string) {
  return list(v).map((pair, i) => {
    const m = /^([\w]{1,10})\s*=\s*(.+)$/.exec(pair);
    return m ? { id: m[1]!, text: m[2]!.trim() } : { id: String.fromCharCode(97 + i), text: pair };
  });
}

function parseAnswer(type: string, v: string): unknown {
  switch (type) {
    case 'single':
      return v;
    case 'multiple':
      return v.split(/[,|]/).map((s) => s.trim()).filter(Boolean);
    case 'true_false':
      return /^true$/i.test(v) ? true : /^false$/i.test(v) ? false : v;
    case 'fill_blank':
      return list(v);
    case 'numerical': {
      const m = /^\s*(-?[\d.]+)\s*(?:(?:±|\+-|\+\/-)\s*([\d.]+))?\s*$/.exec(v);
      return m ? { value: Number(m[1]), tolerance: m[2] ? Number(m[2]) : 0 } : v;
    }
    case 'match':
      return Object.fromEntries(list(v).map((p) => p.split('=').map((s) => s.trim()) as [string, string]));
    default:
      return blankToUndef(v);
  }
}

async function rowToInput(resource: Importable, row: Record<string, string>, boardBySlug: Map<string, string>) {
  if (resource === 'subjects') {
    const board = boardBySlug.get(row.board?.toLowerCase() ?? '') ?? row.board;
    return {
      board,
      classLevel: row.classlevel,
      name: row.name,
      code: row.code,
      streams: list(row.streams ?? ''),
      isElective: bool(row.iselective ?? ''),
      description: row.description ?? '',
    };
  }
  if (resource === 'chapters') {
    return { syllabusVersion: row.syllabusversion, order: row.order || 1, title: row.title, summary: row.summary ?? '' };
  }
  const type = row.type ?? '';
  return {
    type,
    stem: row.stem,
    options: type === 'match' ? parseOptions(row.options?.split('||')[0] ?? '') : parseOptions(row.options ?? ''),
    matchOptions: type === 'match' ? parseOptions(row.options?.split('||')[1] ?? '') : [],
    answer: parseAnswer(type, row.answer ?? ''),
    explanation: row.explanation ?? '',
    marks: row.marks || 1,
    negativeMarks: row.negativemarks || 0,
    difficulty: row.difficulty || 'medium',
    chapter: row.chapter ?? '',
    subject: row.subject ?? '',
    topic: row.topic ?? '',
    isImportant: bool(row.isimportant ?? ''),
    tags: list(row.tags ?? ''),
    source: {
      kind: row.sourcekind || 'original',
      name: row.sourcename || 'Learnora Editorial',
      url: row.sourceurl ?? '',
      license: row.license || 'unknown',
    },
  };
}

export async function runImport(resource: Importable, csv: string, dryRun: boolean, actorId: string) {
  const cfg = RESOURCE_MAP.get(resource);
  if (!cfg) throw ApiError.badRequest('Unknown resource');
  const rows = csvToObjects(csv);
  if (!rows.length) throw ApiError.badRequest('The CSV has no data rows.');
  if (rows.length > 2000) throw ApiError.badRequest('Import at most 2,000 rows at a time.');

  const boards = await Board.find().select('slug abbreviation').lean();
  const boardBySlug = new Map<string, string>();
  for (const b of boards) {
    boardBySlug.set(b.slug, String(b._id));
    boardBySlug.set(b.abbreviation.toLowerCase(), String(b._id));
  }

  const report: { row: number; ok: boolean; errors?: string[]; id?: string }[] = [];
  let created = 0;

  for (const [i, raw] of rows.entries()) {
    const rowNo = i + 2; // 1-based + header
    try {
      const parsed = cfg.schema.safeParse(await rowToInput(resource, raw, boardBySlug));
      if (!parsed.success) {
        report.push({ row: rowNo, ok: false, errors: parsed.error.issues.map((x) => `${x.path.join('.') || 'row'}: ${x.message}`) });
        continue;
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let data = parsed.data as Record<string, any>;
      if (cfg.prepare) data = await cfg.prepare(data, { actorId });
      if (dryRun) {
        report.push({ row: rowNo, ok: true });
        continue;
      }
      if (cfg.workflow) data.workflow = { status: 'draft', version: 1, createdBy: actorId };
      const doc = await cfg.model.create(data);
      if (resource === 'chapters') {
        const topics = list(raw.topics ?? '');
        if (topics.length) await Topic.insertMany(topics.map((title, idx) => ({ chapter: doc._id, title, order: idx + 1 })));
      }
      created += 1;
      report.push({ row: rowNo, ok: true, id: String(doc._id) });
    } catch (err) {
      const e = err as { message?: string; details?: { path: string; message: string }[] };
      const errors = Array.isArray(e.details) ? e.details.map((d) => `${d.path}: ${d.message}`) : [e.message ?? 'Failed'];
      report.push({ row: rowNo, ok: false, errors });
    }
  }

  if (!dryRun) await AdminActivity.create({ actor: actorId, action: 'import', entityType: cfg.entityType, meta: { rows: rows.length, created } });
  return { total: rows.length, valid: report.filter((r) => r.ok).length, created, dryRun, rows: report };
}
