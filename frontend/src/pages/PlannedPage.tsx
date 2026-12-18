import { Hammer } from 'lucide-react';
import { ButtonLink } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { useDocumentMeta } from '../lib/useDocumentMeta';

/**
 * Honest placeholder for routes whose features are scheduled for a later
 * build phase. Keeps navigation working without pretending the feature exists.
 */
export default function PlannedPage({ title, description }: { title: string; description: string }) {
  useDocumentMeta(title);
  return (
    <Container className="py-20">
      <div className="mx-auto max-w-xl rounded-[var(--radius-panel)] border border-line bg-surface p-8 text-center shadow-card sm:p-12">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
          <Hammer className="size-6" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-2xl font-semibold sm:text-3xl">{title}</h1>
        <p className="mt-3 leading-relaxed text-muted">{description}</p>
        <ButtonLink to="/boards" variant="secondary" className="mt-7">
          Explore boards meanwhile
        </ButtonLink>
      </div>
    </Container>
  );
}
