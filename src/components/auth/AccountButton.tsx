'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { LogIn, LogOut, UserRound } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { useAuth } from './AuthProvider';

/** Кнопка аккаунта в шапке: «Войти» или меню с почтой и выходом. */
export default function AccountButton({ short = false }: { short?: boolean }) {
  const { t } = useLanguage();
  const { ready, enabled, email, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  if (!enabled) return null;
  if (!ready) return <div className="h-10 w-10 animate-pulse rounded-xl bg-surface sm:w-24" />;

  if (!email) {
    return (
      <Link href="/my" className="btn-primary px-3 py-2 text-sm">
        <LogIn className="h-4 w-4" />
        {!short && t.auth.signIn}
      </Link>
    );
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={email}
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-ink transition hover:border-ink-3"
      >
        <UserRound className="h-4 w-4 text-brand" />
        {!short && <span className="max-w-[10rem] truncate">{email}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-64 rounded-2xl border border-line bg-surface p-2 shadow-pop">
          <p className="truncate px-3 py-2 text-xs text-ink-3">{email}</p>
          <Link
            href="/my"
            onClick={() => setOpen(false)}
            className="block rounded-xl px-3 py-2 text-sm font-semibold hover:bg-canvas"
          >
            {t.nav.myWishes}
          </Link>
          <button
            type="button"
            onClick={async () => {
              setOpen(false);
              await signOut();
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-ink-2 hover:bg-canvas hover:text-ink"
          >
            <LogOut className="h-4 w-4" />
            {t.auth.signOut}
          </button>
        </div>
      )}
    </div>
  );
}
