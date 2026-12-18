import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { api, ApiRequestError } from '../../lib/api';
import type { PublicUser } from '../../lib/types';

export function PendingConsentBanner({ user }: { user: PublicUser }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  if (user.status !== 'pending_guardian_consent') return null;

  async function resend() {
    setBusy(true);
    setMsg('');
    try {
      const { data } = await api.post<{ message: string }>('/auth/guardian-consent/resend');
      setMsg(data.message);
    } catch (err) {
      setMsg(err instanceof ApiRequestError ? err.message : 'Could not send. Try again later.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="status" className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-gold-400/50 bg-gold-50 p-5 sm:flex-row sm:items-center">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gold-100 text-brand-700">
        <MailCheck className="size-5" aria-hidden="true" />
      </span>
      <div className="flex-1">
        <p className="font-semibold text-fg">Waiting for your parent or guardian</p>
        <p className="mt-0.5 text-sm text-ink">
          We emailed <strong>{user.guardian?.email}</strong> a link to approve your account. Ask them to check their inbox.
        </p>
        {msg && <p className="mt-1.5 text-sm text-brand-700">{msg}</p>}
      </div>
      <Button variant="secondary" size="sm" onClick={resend} disabled={busy}>
        {busy ? 'Sending…' : 'Resend email'}
      </Button>
    </div>
  );
}
