import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../lib/auth';
import { Button, Field, Input, Logo } from '../components/ui';

export function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen grid place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Link to="/" className="flex justify-center mb-8"><Logo className="text-lg" /></Link>
        <div className="card p-6 sm:p-8">
          <h1 className="text-xl font-semibold">{title}</h1>
          {subtitle && <p className="text-sm text-muted mt-1">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <div className="text-center text-sm text-muted mt-6">{footer}</div>}
      </div>
    </div>
  );
}

export default function Login() {
  const [params, setParams] = useSearchParams();
  const isRegister = params.get('mode') === 'register';
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isRegister) await register(form.name, form.email, form.password);
      else await login(form.email, form.password);
      navigate(location.state?.from || '/dashboard', { replace: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={isRegister ? 'Create your account' : 'Welcome back'}
      subtitle={isRegister ? 'Start organising your job hunt in a minute.' : 'Log in to pick up where you left off.'}
      footer={isRegister
        ? <>Already have an account? <button className="text-brand hover:underline" onClick={() => setParams({})}>Log in</button></>
        : <>New here? <button className="text-brand hover:underline" onClick={() => setParams({ mode: 'register' })}>Create an account</button></>}
    >
      <form onSubmit={submit} className="space-y-4">
        {isRegister && (
          <Field label="Name">{(id) => <Input id={id} value={form.name} onChange={set('name')} autoComplete="name" required />}</Field>
        )}
        <Field label="Email">{(id) => <Input id={id} type="email" value={form.email} onChange={set('email')} autoComplete="email" required />}</Field>
        <Field label="Password" hint={isRegister ? 'At least 8 characters' : undefined}>
          {(id) => (
            <Input id={id} type="password" value={form.password} onChange={set('password')} required
              minLength={isRegister ? 8 : undefined} autoComplete={isRegister ? 'new-password' : 'current-password'} />
          )}
        </Field>
        {!isRegister && (
          <div className="text-right -mt-2">
            <Link to="/forgot-password" className="text-xs text-muted hover:text-fg">Forgot password?</Link>
          </div>
        )}
        <Button type="submit" loading={loading} className="w-full justify-center">
          {isRegister ? 'Create account' : 'Log in'}
        </Button>
      </form>
    </AuthShell>
  );
}
