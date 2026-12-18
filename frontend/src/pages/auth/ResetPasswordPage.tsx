import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Alert, PasswordField } from '../../components/ui/Form';
import { AuthShell } from '../../features/auth/AuthShell';
import { api, ApiRequestError } from '../../lib/api';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError('');
    if (password !== confirm) return setErrors({ confirm: 'Passwords don’t match' });
    setBusy(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      navigate('/login?reset=1', { replace: true });
    } catch (err) {
      if (err instanceof ApiRequestError) {
        const f = err.fieldErrors;
        if (f.password) setErrors({ password: f.password });
        else setFormError(f.token ? 'This reset link is invalid.' : err.message);
      } else setFormError('Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  if (!token)
    return (
      <AuthShell title="Link missing">
        <Alert tone="error">This page needs the link from your reset email.</Alert>
        <Link to="/forgot-password" className="mt-5 inline-block font-medium text-brand-600 hover:underline">
          Request a new link
        </Link>
      </AuthShell>
    );

  return (
    <AuthShell title="Choose a new password" subtitle="You’ll be signed out everywhere else after this.">
      {formError && (
        <Alert tone="error" className="mb-5">
          {formError}{' '}
          <Link to="/forgot-password" className="font-medium underline">
            Request a new link
          </Link>
        </Alert>
      )}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint="At least 8 characters, with a letter and a number." />
        <PasswordField label="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? 'Saving…' : 'Save new password'}
        </Button>
      </form>
    </AuthShell>
  );
}
