import { BookOpen, CheckCircle2, GraduationCap, Layers, LineChart, School, type LucideIcon } from 'lucide-react';

/**
 * The Learnora "path" motif: a dotted route with milestones, standing for
 * the learning journey in the tagline. Purely illustrative — no data claims.
 */
const STEPS: { icon: LucideIcon; title: string; hint: string }[] = [
  { icon: School, title: 'Your board', hint: 'CBSE, CISCE or your State Board' },
  { icon: GraduationCap, title: 'Your class & medium', hint: 'Class 1 to 12, in your language' },
  { icon: Layers, title: 'Your subjects', hint: 'Only what your syllabus includes' },
  { icon: BookOpen, title: 'Chapter by chapter', hint: 'Notes, videos and solved questions' },
  { icon: CheckCircle2, title: 'Practice & tests', hint: 'Quizzes, chapter tests, mock exams' },
  { icon: LineChart, title: 'See your progress', hint: 'Strong topics, weak topics, next steps' },
];

export function JourneyPath() {
  return (
    <div className="relative rounded-[var(--radius-panel)] border border-line bg-surface p-6 shadow-raised sm:p-8">
      <div className="mb-6 flex items-center justify-between">
        <p className="text-sm font-semibold text-fg">Your learning path</p>
        <span className="hidden text-xs text-muted sm:inline">Set up once · personalised everywhere</span>
      </div>
      <ol className="relative space-y-5">
        {/* dotted route */}
        <span
          aria-hidden="true"
          className="absolute bottom-4 left-[19px] top-4 w-px border-l-2 border-dotted border-brand-200"
        />
        {STEPS.map(({ icon: Icon, title, hint }, i) => {
          const done = i < 2;
          const current = i === 2;
          return (
            <li key={title} className="relative flex items-center gap-4">
              <span
                className={
                  'relative z-10 grid size-10 shrink-0 place-items-center rounded-full border-2 ' +
                  (done
                    ? 'border-leaf-500 bg-leaf-500 text-canvas'
                    : current
                      ? 'border-brand-500 bg-brand-50 text-brand-600 ring-4 ring-brand-100'
                      : 'border-line bg-surface text-muted')
                }
              >
                <Icon className="size-[18px]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className={'text-[15px] font-semibold ' + (done || current ? 'text-fg' : 'text-ink/70')}>{title}</p>
                <p className="truncate text-sm text-muted">{hint}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
