import { Compass } from 'lucide-react';
import { ButtonLink } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { useDocumentMeta } from '../lib/useDocumentMeta';

export default function NotFoundPage() {
  useDocumentMeta('Page not found');
  return (
    <Container className="flex flex-col items-center py-24 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
        <Compass className="size-7" aria-hidden="true" />
      </span>
      <h1 className="mt-6 text-3xl font-semibold">This page took a wrong turn</h1>
      <p className="mt-3 max-w-md text-muted">The link may be old or mistyped. Let’s get you back on your learning path.</p>
      <div className="mt-8 flex gap-3">
        <ButtonLink to="/">Go home</ButtonLink>
        <ButtonLink to="/boards" variant="secondary">
          Explore boards
        </ButtonLink>
      </div>
    </Container>
  );
}
