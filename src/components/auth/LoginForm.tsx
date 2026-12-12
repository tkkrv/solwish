'use client';

import { useState } from 'react';
import { ArrowLeft, Mail } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { fmt } from '@/i18n';
import { getBrowserSupabase } from '@/lib/client/supabase';
import Spinner from '@/components/ui/Spinner';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Вход по почте: код из письма (или ссылка в том же письме). */
export default function LoginForm({ redirectTo }: { redirectTo?: string }) {
  const { t } = useLanguage();
  const a = t.auth;
  const supabase = getBrowserSupabase();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!supabase) return <p className="text-sm text-ink-3">{a.disabled}</p>;

  const errText = (e: { status?: number; message?: string } | null) =>
    e?.status === 429 || /rate limit|too many/i.test(e?.message || '') ? a.tooMany : t.errors.generic;

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const value = email.trim().toLowerCase();
    if (!EMAIL_RE.test(value)) {
      setError(a.badEmail);
      return;
    }
    setBusy(true);
    setError('');
    const { error: err } = await supabase.auth.signInWithOtp({
      email: value,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: redirectTo || (typeof window !== 'undefined' ? window.location.href.split('#')[0] : undefined),
      },
    });
    setBusy(false);
    if (err) {
      setError(errText(err));
      return;
    }
    setEmail(value);
    setStep('code');
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = code.replace(/\D/g, '');
    if (token.length < 6) {
      setError(a.badCode);
      return;
    }
    setBusy(true);
    setError('');
    const { error: err } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
    setBusy(false);
    if (err) setError(err.status === 429 ? a.tooMany : a.badCode);
    // Успех: AuthProvider получит новую сессию через onAuthStateChange.
  };

  if (step === 'code') {
    return (
      <form onSubmit={verify} noValidate className="space-y-3">
        <p className="text-sm text-ink-2">{fmt(a.codeSent, { email })}</p>
        <div>
          <label htmlFor="otp" className="field-label">
            {a.code}
          </label>
          <input
            id="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={10}
            className={`input text-center font-mono text-xl tracking-[0.4em] ${error ? 'input-error' : ''}`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="••••••"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy && <Spinner />}
          {busy ? a.verifying : a.verify}
        </button>
        <div className="flex items-center justify-between text-sm">
          <button
            type="button"
            onClick={() => {
              setStep('email');
              setCode('');
              setError('');
            }}
            className="inline-flex items-center gap-1 font-semibold text-ink-2 hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" />
            {a.changeEmail}
          </button>
          <button type="button" disabled={busy} onClick={() => sendCode()} className="font-semibold text-brand hover:text-brand-strong">
            {a.resend}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={sendCode} noValidate className="space-y-3">
      <div>
        <label htmlFor="login-email" className="field-label">
          {a.email}
        </label>
        <input
          id="login-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          className={`input ${error ? 'input-error' : ''}`}
          value={email}
          placeholder={a.emailPh}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="btn-primary w-full">
        {busy ? <Spinner /> : <Mail className="h-4 w-4" />}
        {busy ? a.sending : a.sendCode}
      </button>
      <p className="text-center text-xs text-ink-3">{a.noSpam}</p>
    </form>
  );
}
