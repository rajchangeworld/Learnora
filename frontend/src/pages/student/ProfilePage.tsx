import { useState, type FormEvent } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Alert, TextField } from '../../components/ui/Form';
import { useAuth } from '../../features/auth/AuthContext';
import { api, ApiRequestError } from '../../lib/api';
import type { PublicUser } from '../../lib/types';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  useDocumentMeta('Profile');
  const [name, setName] = useState(user?.name ?? '');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSaved(false);
    setBusy(true);
    try {
      const { data } = await api.patch<PublicUser>('/users/me', { name });
      setUser(data);
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiRequestError ? (err.fieldErrors.name ?? err.message) : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  const statusBadge =
    user.status === 'active' ? <Badge tone="leaf">Active</Badge> : <Badge tone="warn">Waiting for guardian approval</Badge>;

  return (
    <div className="grid w-full items-start gap-6 xl:grid-cols-2 xl:[&>h1]:col-span-2">
      <h1 className="text-3xl font-semibold">Profile</h1>

      <Card className="p-6">
        <h2 className="text-lg font-semibold">Personal details</h2>
        <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4">
          <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={error} autoComplete="name" />
          <TextField label="Email" value={user.email} disabled hint="Contact support to change your email." />
          {saved && <Alert tone="success">Saved.</Alert>}
          <Button type="submit" disabled={busy || name.trim() === user.name}>
            {busy ? 'Saving…' : 'Save changes'}
          </Button>
        </form>
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-semibold">Account</h2>
        <dl className="mt-4 divide-y divide-line text-sm">
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-muted">Status</dt>
            <dd>{statusBadge}</dd>
          </div>
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-muted">Age group</dt>
            <dd className="font-medium text-fg">{user.ageGroup === 'under_18' ? 'Under 18' : '18 or older'}</dd>
          </div>
          {user.guardian && (
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-muted">Parent / guardian</dt>
              <dd className="text-right font-medium text-fg">
                {user.guardian.email}
                {user.guardian.consentedAt && (
                  <span className="block text-xs font-normal text-muted">Approved {new Date(user.guardian.consentedAt).toLocaleDateString('en-IN')}</span>
                )}
              </dd>
            </div>
          )}
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-muted">Member since</dt>
            <dd className="font-medium text-fg">{new Date(user.createdAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
