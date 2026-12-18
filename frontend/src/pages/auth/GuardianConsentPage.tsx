import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Form';
import { AuthShell } from '../../features/auth/AuthShell';
import { api, ApiRequestError } from '../../lib/api';

const WHAT_WE_STORE = [
  'Their name and email address',
  'Whether they are under 18 (no date of birth)',
  'Their board, class, medium and study progress',
];

const WHAT_WE_DONT = ['Sell or share their data', 'Show them targeted advertising', 'Ask for their phone number, address or photo'];

export default function GuardianConsentPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [result, setResult] = useState<{ studentFirstName: string; approved: boolean } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'approve' | 'decline' | null>(null);

  async function respond(approve: boolean) {
    setError('');
    setBusy(approve ? 'approve' : 'decline');
    try {
      const { data } = await api.post<{ studentFirstName: string; approved: boolean }>('/auth/guardian-consent', { token, approve });
      setResult(data);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Something went wrong.');
    } finally {
      setBusy(null);
    }
  }

  if (result)
    return (
      <AuthShell title={result.approved ? 'Thank you!' : 'Request declined'}>
        {result.approved ? (
          <div className="flex gap-3">
            <CheckCircle2 className="size-6 shrink-0 text-leaf-600" aria-hidden="true" />
            <p className="text-ink">
              {result.studentFirstName}’s Learnora account is now active. You can close this page.
            </p>
          </div>
        ) : (
          <p className="text-ink">
            {result.studentFirstName}’s account has been closed and their details will be deleted. You can close this page.
          </p>
        )}
      </AuthShell>
    );

  return (
    <AuthShell
      wide
      title="Parent or guardian approval"
      subtitle="A student has asked to use Learnora and listed you as their parent or guardian."
    >
      {!token ? (
        <Alert tone="error">This page needs the link from the approval email.</Alert>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <h2 className="text-sm font-semibold text-fg">What we store</h2>
              <ul className="mt-2 space-y-1.5 text-sm text-ink">
                {WHAT_WE_STORE.map((t) => (
                  <li key={t} className="flex gap-2">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-leaf-500" aria-hidden="true" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-fg">What we never do</h2>
              <ul className="mt-2 space-y-1.5 text-sm text-ink">
                {WHAT_WE_DONT.map((t) => (
                  <li key={t} className="flex gap-2">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-5 text-sm text-muted">
            Read the full <Link to="/privacy" className="font-medium text-brand-600 hover:underline">privacy policy</Link>.
            You can ask us to delete the account at any time.
          </p>
          {error && (
            <Alert tone="error" className="mt-5">
              {error}
            </Alert>
          )}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button size="lg" className="flex-1" onClick={() => respond(true)} disabled={busy !== null}>
              {busy === 'approve' ? 'Approving…' : 'Approve account'}
            </Button>
            <Button size="lg" variant="secondary" className="flex-1" onClick={() => respond(false)} disabled={busy !== null}>
              {busy === 'decline' ? 'Declining…' : 'Decline'}
            </Button>
          </div>
        </>
      )}
    </AuthShell>
  );
}
