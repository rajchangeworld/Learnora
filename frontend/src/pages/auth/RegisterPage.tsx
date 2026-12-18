import { ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Alert, ChoiceCard, PasswordField, TextField } from '../../components/ui/Form';
import { useAuth } from '../../features/auth/AuthContext';
import { AuthShell } from '../../features/auth/AuthShell';
import { ApiRequestError } from '../../lib/api';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', ageGroup: '', guardianEmail: '' });
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const isMinor = form.ageGroup === 'under_18';

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError('');
    if (!form.ageGroup) return setErrors({ ageGroup: 'Tell us whether you are under 18' });
    if (!agreed) return setErrors({ agreed: 'Please accept to continue' });
    setBusy(true);
    try {
      await register({
        name: form.name,
        email: form.email,
        password: form.password,
        ageGroup: form.ageGroup as 'under_18' | 'adult',
        guardianEmail: isMinor ? form.guardianEmail : undefined,
      });
      navigate('/onboarding', { replace: true });
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setErrors(err.fieldErrors);
        if (!Object.keys(err.fieldErrors).length) setFormError(err.message);
      } else setFormError('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      wide
      title="Create your free account"
      subtitle="It takes a minute. Next, you’ll pick your board and class."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-brand-600 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {formError && (
        <Alert tone="error" className="mb-5">
          {formError}
        </Alert>
      )}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <TextField label="Full name" autoComplete="name" required value={form.name} onChange={(e) => set('name')(e.target.value)} error={errors.name} />
        <TextField label="Email" type="email" autoComplete="email" required value={form.email} onChange={(e) => set('email')(e.target.value)} error={errors.email} />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={(e) => set('password')(e.target.value)}
          error={errors.password}
          hint="At least 8 characters, with a letter and a number."
        />

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-fg">How old are you?</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <ChoiceCard name="ageGroup" value="under_18" checked={form.ageGroup === 'under_18'} onChange={set('ageGroup')} title="Under 18" description="A parent or guardian will approve" />
            <ChoiceCard name="ageGroup" value="adult" checked={form.ageGroup === 'adult'} onChange={set('ageGroup')} title="18 or older" />
          </div>
          {errors.ageGroup && <p className="mt-1.5 text-sm text-danger-600">{errors.ageGroup}</p>}
        </fieldset>

        {isMinor && (
          <div className="rounded-xl border border-gold-400/40 bg-gold-50 p-4">
            <TextField
              label="Parent or guardian’s email"
              type="email"
              autoComplete="off"
              required
              value={form.guardianEmail}
              onChange={(e) => set('guardianEmail')(e.target.value)}
              error={errors.guardianEmail}
              hint="We’ll email them a link to approve your account. You can start setting up while you wait."
            />
          </div>
        )}

        <div>
          <label className="flex cursor-pointer items-start gap-3 text-sm text-ink">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-brand-500)]" />
            <span>
              I agree to the{' '}
              <Link to="/terms" className="font-medium text-brand-600 hover:underline">terms</Link> and{' '}
              <Link to="/privacy" className="font-medium text-brand-600 hover:underline">privacy policy</Link>.
            </span>
          </label>
          {errors.agreed && <p className="mt-1.5 text-sm text-danger-600">{errors.agreed}</p>}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </Button>
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-leaf-600" aria-hidden="true" />
          We only ask for what we need. No phone number, no address, no ads aimed at students.
        </p>
      </form>
    </AuthShell>
  );
}
