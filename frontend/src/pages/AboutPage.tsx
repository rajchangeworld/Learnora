import { ButtonLink } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { useDocumentMeta } from '../lib/useDocumentMeta';

export default function AboutPage() {
  useDocumentMeta('About', 'Learnora is a school learning and exam preparation platform for students across India.');
  return (
    <Container className="grid gap-10 py-12 sm:py-20 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
      <div>
        <p className="text-sm font-semibold text-brand-600">About Learnora</p>
        <h1 className="mt-2 text-3xl font-semibold sm:text-5xl">Everything a school student needs, in one place</h1>
        <ButtonLink to="/boards" className="mt-8">
          Explore boards
        </ButtonLink>
        <img src="/images/hero-student.svg" alt="A student studying at a desk with a laptop and books" width={640} height={520} loading="lazy" className="mt-10 w-full max-w-[520px]" />
      </div>
      <div className="space-y-5 text-base leading-relaxed text-muted sm:text-lg">
        <p>
          Indian students learn under dozens of boards, in many languages, with syllabi that change from session to
          session. Good material exists, but it’s scattered — and it’s often hard to tell what’s accurate, current or
          official.
        </p>
        <p>
          Learnora brings notes, previous year papers, tests, videos and board updates together, organised by the exact
          board, class, medium and session a student studies in. Every resource carries its source, and nothing is
          labelled official unless it comes from the board itself.
        </p>
        <p>
          We’re starting with CBSE Classes 9–12 and expanding board by board, so every section that’s open is genuinely
          ready to learn from.
        </p>
      </div>
    </Container>
  );
}
