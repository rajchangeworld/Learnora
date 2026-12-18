import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Alert, PasswordField } from '../../components/ui/Form';
import { useAuth } from '../../features/auth/AuthContext';
import { api, ApiRequestError } from '../../lib/api';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

function ChangePassword() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setOk('');
    setBusy(true);
    try {
      const { data } = await api.post<{ message: string }>('/users/me/password', form);
      setOk(data.message);
      setForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      setErrors(err instanceof ApiRequestError ? { ...err.fieldErrors, form: Object.keys(err.fieldErrors).length ? '' : err.message } : { form: 'Could not save.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <h2 className="text-lg font-semibold">Change password</h2>
      <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4">
        <PasswordField label="Current password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm((f) => ({ ...f, currentPassword: e.target.value }))} error={errors.currentPassword} />
        <PasswordField label="New password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm((f) => ({ ...f, newPassword: e.target.value }))} error={errors.newPassword} hint="At least 8 characters, with a letter and a number." />
        {errors.form && <Alert tone="error">{errors.form}</Alert>}
        {ok && <Alert tone="success">{ok}</Alert>}
        <Button type="submit" disabled={busy || !form.currentPassword || !form.newPassword}>
          {busy ? 'Saving…' : 'Update password'}
        </Button>
      </form>
    </Card>
  );
}

function DeleteAccount() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/users/me/deletion-request', { password });
      await logout().catch(() => undefined);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiRequestError ? (err.fieldErrors.password ?? err.message) : 'Could not complete the request.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="border-danger-600/25 p-6">
      <h2 className="text-lg font-semibold text-danger-600">Delete account</h2>
      <p className="mt-2 text-sm text-muted">
        Your account is closed immediately and your data is permanently deleted within 30 days. This can’t be undone.
      </p>
      {!open ? (
        <Button variant="secondary" className="mt-5 border-danger-600/30 text-danger-600 hover:bg-danger-50" onClick={() => setOpen(true)}>
          Delete my account…
        </Button>
      ) : (
        <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4">
          <PasswordField label="Enter your password to confirm" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error} />
          <div className="flex gap-3">
            <Button type="submit" className="bg-danger-600 hover:bg-danger-600/90 active:bg-danger-600" disabled={busy || !password}>
              {busy ? 'Deleting…' : 'Permanently delete'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

export default function SettingsPage() {
  useDocumentMeta('Settings');
  return (
    <div className="grid w-full items-start gap-6 xl:grid-cols-2 xl:[&>h1]:col-span-2 xl:[&>*:nth-child(2)]:col-span-2">
      <h1 className="text-3xl font-semibold">Settings</h1>
      <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Study preferences</h2>
          <p className="mt-1 text-sm text-muted">Board, state, class, session, medium and stream.</p>
        </div>
        <ButtonLink to="/onboarding" variant="secondary">
          Change preferences
        </ButtonLink>
      </Card>
      <ChangePassword />
      <DeleteAccount />
    </div>
  );
}
