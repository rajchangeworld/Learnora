import {
  ArrowRight,
  BadgeCheck,
  Bell,
  BookOpenText,
  ClipboardCheck,
  FileText,
  Link2,
  LineChart,
  PlayCircle,
  School,
  ShieldCheck,
} from 'lucide-react';
import { ButtonLink } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Container, SectionHeading } from '../components/ui/Container';
import { EmptyState, ErrorState } from '../components/ui/States';
import { BoardCard, BoardCardSkeleton } from '../features/boards/BoardCard';
import { useBoards, useJurisdictions } from '../features/boards/boardsApi';
import { JourneyPath } from '../features/home/JourneyPath';
import { useDocumentMeta } from '../lib/useDocumentMeta';

const STAGES = [
  {
    range: 'Classes 1–5',
    name: 'Foundation',
    text: 'Simple explanations, picture-led notes, worksheets and fun quizzes with big, friendly buttons.',
    tone: 'bg-leaf-50 text-leaf-700',
    image: '/images/stage-foundation.svg',
    alt: 'Alphabet blocks, a crayon and a star',
  },
  {
    range: 'Classes 6–8',
    name: 'Concept building',
    text: 'Detailed notes, definitions, visual lessons, MCQs and chapter tests to lock in the basics.',
    tone: 'bg-brand-50 text-brand-700',
    image: '/images/stage-middle.svg',
    alt: 'A globe, a microscope and a ruler',
  },
  {
    range: 'Classes 9–10',
    name: 'Board preparation',
    text: 'Previous year papers, sample papers, marking schemes, mock exams and revision plans.',
    tone: 'bg-warn-50 text-warn-600',
    image: '/images/stage-secondary.svg',
    alt: 'An exam paper with ticks, a pencil and a clock',
  },
  {
    range: 'Classes 11–12',
    name: 'Senior secondary',
    text: 'Science, Commerce and Humanities streams with numericals, case studies and long answers.',
    tone: 'bg-white/5 text-fg',
    image: '/images/stage-senior.svg',
    alt: 'A graduation cap, a flask, a calculator and a rising chart',
  },
];

const FEATURES = [
  { icon: BookOpenText, title: 'Chapter-wise notes', text: 'Detailed, short and revision notes, formula sheets and diagrams for every chapter.' },
  { icon: FileText, title: 'Previous year papers', text: 'Papers, answer keys and marking schemes, filtered by board, class, subject and year.' },
  { icon: ClipboardCheck, title: 'Online tests', text: 'Timed tests with a question palette, mark-for-review and instant, explained results.' },
  { icon: PlayCircle, title: 'Video lessons', text: 'Chapter and topic videos from authorised sources, linked to the notes they support.' },
  { icon: Bell, title: 'Official board updates', text: 'Date sheets, results and circulars — summarised, with a link to the official notice.' },
  { icon: LineChart, title: 'Progress tracking', text: 'Syllabus completion, test history and the topics that need another look.' },
];

const PROMISES = [
  { icon: BadgeCheck, title: 'Reviewed before it’s published', text: 'Every note, paper and question goes through draft, review and verification before students see it.' },
  { icon: Link2, title: 'Sources on everything', text: 'Each resource shows where it came from. “Official” appears only when the source is the board itself.' },
  { icon: ShieldCheck, title: 'Safe for school students', text: 'We collect the minimum, involve parents for younger students, and never sell or advertise against student data.' },
];

const ROLLOUT = [
  { step: 'Pilot', title: 'CBSE Classes 9–12', text: 'English and Hindi, selected subjects, sample papers and chapter tests.' },
  { step: 'Next', title: 'CBSE 1–8 and CISCE', text: 'More subjects, videos and tests.' },
  { step: 'Then', title: 'State Boards', text: 'Regional languages and state-specific exam resources.' },
  { step: 'Later', title: 'Parents, teachers, schools', text: 'Guided doubt help and institution accounts.' },
];

function BoardsPreview() {
  const boards = useBoards({ limit: 6 });
  const states = useJurisdictions();
  const stateCount = states.data?.filter((j) => j.type !== 'national').length;

  return (
    <section className="py-20 sm:py-24" aria-labelledby="boards-heading">
      <Container>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div id="boards-heading">
            <SectionHeading
              eyebrow="Boards"
              title="Built around your board’s syllabus"
              description={
                stateCount
                  ? `Set up for national boards and all ${stateCount} states and union territories. Boards go live as verified content is added.`
                  : 'Set up for national boards and every state and union territory. Boards go live as verified content is added.'
              }
            />
          </div>
          <ButtonLink to="/boards" variant="secondary" className="self-start sm:self-auto">
            All boards <ArrowRight className="size-4" />
          </ButtonLink>
        </div>

        <div className="mt-10">
          {boards.loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {Array.from({ length: 3 }, (_, i) => (
                <BoardCardSkeleton key={i} />
              ))}
            </div>
          ) : boards.error ? (
            <ErrorState message={boards.error.message} onRetry={boards.reload} />
          ) : !boards.data?.length ? (
            <EmptyState icon={School} title="Boards are being set up" description="Check back soon — we’re adding boards with verified details." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {boards.data.map((b) => (
                <BoardCard key={b._id} board={b} />
              ))}
            </div>
          )}
        </div>
      </Container>
    </section>
  );
}

export default function HomePage() {
  useDocumentMeta(
    undefined,
    'Chapter-wise notes, previous year papers, online tests and official board updates for Classes 1–12 across CBSE, CISCE and State Boards in India.',
  );

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(var(--color-line)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />
        <Container className="relative grid items-center gap-10 pb-8 pt-10 sm:pt-16 lg:grid-cols-2 lg:gap-16 lg:pb-12 lg:pt-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm text-muted shadow-card">
              <span className="size-1.5 rounded-full bg-leaf-500" aria-hidden="true" />
              For Classes 1–12 · every board in India
            </p>
            <h1 className="mt-6 text-[2.1rem] font-semibold leading-[1.08] min-[400px]:text-[2.6rem] sm:text-6xl 2xl:text-7xl">
              Your learning journey <span className="text-brand-600">starts here.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg 2xl:text-xl">
              Notes, previous year papers, online tests, videos and official board updates — organised for your board,
              your class and your language, in one calm place.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ButtonLink to="/register" size="lg">
                Start learning free <ArrowRight className="size-4" />
              </ButtonLink>
              <ButtonLink to="/boards" size="lg" variant="secondary">
                Explore boards
              </ButtonLink>
            </div>
            <p className="mt-5 text-sm text-muted">Free to start. No ads aimed at students.</p>
          </div>
          <img
            src="/images/hero-student.svg"
            alt="A student studying at a desk with a laptop, books and progress cards"
            width={640}
            height={520}
            fetchPriority="high"
            className="mx-auto w-full max-w-[560px] lg:max-w-none"
          />
        </Container>
      </section>

      <BoardsPreview />

      {/* How it works */}
      <section className="pb-20 sm:pb-24" aria-labelledby="how-heading">
        <Container className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <img src="/images/auth-path.svg" alt="An open book with a path of milestones rising to a graduation cap" width={560} height={600} loading="lazy" className="order-2 mx-auto w-full max-w-[420px] lg:order-1 lg:max-w-[520px]" />
          <div className="order-1 lg:order-2">
            <div id="how-heading">
              <SectionHeading eyebrow="How it works" title="Set up once, personalised everywhere" description="Tell us your board, class and language. From then on every page shows only your syllabus." />
            </div>
            <div className="mt-8">
              <JourneyPath />
            </div>
          </div>
        </Container>
      </section>

      {/* Stages */}
      <section className="border-y border-line bg-surface py-20 sm:py-24" aria-labelledby="stages-heading">
        <Container>
          <div id="stages-heading">
            <SectionHeading
              eyebrow="Every stage"
              title="Grows with the student"
              description="A Class 2 learner and a Class 12 board candidate need different things. Learnora adapts what it shows — and how — to each stage."
            />
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STAGES.map((s) => (
              <Card key={s.range} className="overflow-hidden p-0">
                <img src={s.image} alt={s.alt} width={320} height={180} loading="lazy" className="aspect-[16/9] w-full border-b border-line object-cover" />
                <div className="p-6">
                <span className={`inline-block rounded-lg px-2.5 py-1 text-xs font-semibold ${s.tone}`}>{s.range}</span>
                <h3 className="mt-4 text-lg font-semibold">{s.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{s.text}</p>
                </div>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* Features */}
      <section className="py-20 sm:py-24" aria-labelledby="features-heading">
        <Container>
          <div id="features-heading">
            <SectionHeading
              align="center"
              eyebrow="One platform"
              title="Everything for learning, revision and exams"
              description="No more hunting across ten websites the night before a test."
            />
          </div>
          <div className="mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-surface text-brand-600 shadow-card">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-base font-semibold">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Trust */}
      <section className="pb-20 sm:pb-24" aria-labelledby="trust-heading">
        <Container>
          <div className="rounded-[var(--radius-panel)] border border-line bg-surface px-6 py-12 sm:px-12 sm:py-14">
            <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
              <div id="trust-heading">
                <p className="text-sm font-semibold text-brand-200">Our promise</p>
                <h2 className="mt-2 text-3xl font-semibold text-fg sm:text-[2.25rem] sm:leading-tight">
                  Honest about what’s here
                </h2>
                <p className="mt-4 leading-relaxed text-muted">
                  If a chapter’s notes aren’t ready, we’ll say so — we’ll never fill the gap with unverified material
                  or pretend something is official.
                </p>
              </div>
              <ul className="grid gap-6 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                {PROMISES.map(({ icon: Icon, title, text }) => (
                  <li key={title}>
                    <Icon className="size-6 text-gold-400" aria-hidden="true" />
                    <h3 className="mt-3 text-base font-semibold text-fg">{title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Container>
      </section>

      {/* Rollout */}
      <section className="border-t border-line bg-surface py-20 sm:py-24" aria-labelledby="rollout-heading">
        <Container>
          <div id="rollout-heading">
            <SectionHeading
              eyebrow="Roadmap"
              title="Rolling out board by board"
              description="Built for all of India from day one, filled in carefully so every section that’s open is genuinely useful."
            />
          </div>
          <ol className="relative mt-12 grid gap-6 md:grid-cols-4">
            <span aria-hidden="true" className="absolute left-0 right-0 top-[11px] hidden border-t-2 border-dotted border-brand-200 md:block" />
            {ROLLOUT.map((r, i) => (
              <li key={r.title} className="relative">
                <span
                  className={
                    'relative z-10 block size-6 rounded-full border-[5px] ' +
                    (i === 0 ? 'border-brand-500 bg-surface ring-4 ring-brand-100' : 'border-line bg-surface')
                  }
                  aria-hidden="true"
                />
                <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted">{r.step}</p>
                <h3 className="mt-1 text-base font-semibold">{r.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{r.text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* CTA */}
      <section className="py-20 sm:py-24">
        <Container className="text-center">
          <h2 className="text-3xl font-semibold sm:text-4xl">Set up your learning path in a minute</h2>
          <p className="mx-auto mt-4 max-w-lg text-lg text-muted">
            Pick your board, class and language. We’ll take care of the rest.
          </p>
          <div className="mt-8 flex justify-center">
            <ButtonLink to="/register" size="lg">
              Create your free account <ArrowRight className="size-4" />
            </ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}
