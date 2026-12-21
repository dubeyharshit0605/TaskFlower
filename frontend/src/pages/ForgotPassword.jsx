import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { Button, Field, Input } from '../components/ui';
import { AuthShell } from './Login';

export default function ForgotPassword() {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const sendCode = async (e) => {
    e?.preventDefault();
    setLoading(true);
    try {
      const r = await api.post('/auth/forgot-password', { email });
      toast.success(r.message);
      setStep('reset');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const reset = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const r = await api.post('/auth/reset-password', { email, otp, newPassword: password });
      toast.success(r.message);
      navigate('/login');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={step === 'email' ? 'Reset your password' : 'Enter your code'}
      subtitle={step === 'email' ? "We'll email you a 6-digit code." : `We sent a code to ${email}. It expires in 10 minutes.`}
      footer={<Link to="/login" className="hover:text-fg">Back to log in</Link>}
    >
      {step === 'email' ? (
        <form onSubmit={sendCode} className="space-y-4">
          <Field label="Email">{(id) => <Input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />}</Field>
          <Button type="submit" loading={loading} className="w-full justify-center">Send code</Button>
        </form>
      ) : (
        <form onSubmit={reset} className="space-y-4">
          <Field label="6-digit code">
            {(id) => (
              <Input id={id} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric" autoComplete="one-time-code" className="font-mono tracking-[0.5em] text-center text-lg" required />
            )}
          </Field>
          <Field label="New password" hint="At least 8 characters">
            {(id) => <Input id={id} type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete="new-password" />}
          </Field>
          <Button type="submit" loading={loading} disabled={otp.length !== 6} className="w-full justify-center">Update password</Button>
          <button type="button" onClick={sendCode} className="w-full text-xs text-muted hover:text-fg">Didn't get it? Send again</button>
        </form>
      )}
    </AuthShell>
  );
}
