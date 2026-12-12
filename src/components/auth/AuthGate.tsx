'use client';

import { LogIn } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { useAuth } from './AuthProvider';
import LoginForm from './LoginForm';
import Spinner from '@/components/ui/Spinner';

/** Показывает содержимое только вошедшему пользователю, иначе — форму входа. */
export default function AuthGate({ prompt, children }: { prompt: string; children: React.ReactNode }) {
  const { t } = useLanguage();
  const { ready, userId } = useAuth();
  if (!ready) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-ink-3">
        <Spinner /> {t.common.loading}
      </div>
    );
  }
  if (userId) return <>{children}</>;
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="card p-6 sm:p-8">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
          <LogIn className="h-7 w-7" />
        </div>
        <h1 className="text-center text-xl font-extrabold">{t.auth.title}</h1>
        <p className="mb-6 mt-2 text-center text-ink-2">{prompt}</p>
        <LoginForm />
      </div>
    </div>
  );
}
