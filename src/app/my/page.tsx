'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Clock, Download, Plus, QrCode as QrIcon, Settings2 } from 'lucide-react';
import { POLICY } from '@/lib/config';
import { useLanguage } from '@/i18n/LanguageProvider';
import { fmt } from '@/i18n';
import { formatMoney } from '@/lib/money';
import { daysUntil } from '@/lib/progress';
import { dateLocale } from '@/lib/client/format';
import { fetchJson } from '@/lib/client/errors';
import { useLocationHref } from '@/lib/client/hooks';
import { useAuth } from '@/components/auth/AuthProvider';
import AuthGate from '@/components/auth/AuthGate';
import Cover from '@/components/ui/Cover';
import Progress from '@/components/ui/Progress';
import Spinner from '@/components/ui/Spinner';
import CopyButton from '@/components/ui/CopyButton';
import QrCode from '@/components/ui/QrCode';
import TelegramCard from '@/components/my/TelegramCard';
import type { Wish } from '@/lib/types';

type MyWish = Wish & { stats?: { raised: number; count: number; pending: number } };

function WishRow({ wish }: { wish: MyWish }) {
  const { t, locale } = useLanguage();
  const [showQr, setShowQr] = useState(false);
  const href = useLocationHref();
  const link = href ? `${new URL(href).origin}/w/${wish.id}` : '';
  const stats = wish.stats ?? { raised: 0, count: 0, pending: 0 };
  const money = (v: number) => formatMoney(v, wish.currency, dateLocale(locale));
  const days = daysUntil(wish.eventDate);

  return (
    <li className="card p-4">
      <div className="flex gap-4">
        <Link href={`/w/${wish.id}`} className="shrink-0">
          <Cover src={wish.iconUrl} alt={wish.title} className="h-20 w-20 rounded-xl" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {stats.pending > 0 && (
              <Link href={`/w/${wish.id}/manage`} className="chip border-brand/30 bg-brand-soft py-0.5 text-brand">
                <Clock className="h-3.5 w-3.5" />
                {fmt(t.my.pendingBadge, { count: stats.pending })}
              </Link>
            )}
            {wish.closed && <span className="chip py-0.5 text-ink-3">{t.my.closedBadge}</span>}
            {days !== null && days >= 0 && !wish.closed && (
              <span className="chip py-0.5 text-brand">{days === 0 ? t.wish.today : fmt(t.wish.daysLeft, { n: days })}</span>
            )}
          </div>
          <Link href={`/w/${wish.id}`} className="mt-1 block truncate font-bold hover:text-brand">
            {wish.title}
          </Link>
          <div className="mt-2">
            <Progress value={wish.goal ? stats.raised / wish.goal : 0} />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-ink-2">
            <span>{fmt(t.wish.raised, { raised: money(stats.raised), goal: money(wish.goal) })}</span>
            <span className="text-ink-3">{fmt(t.wish.giftsCount, { count: stats.count })}</span>
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <CopyButton value={link} label={t.my.copyLink} className="btn-secondary px-3 py-1.5 text-sm" />
        <button
          type="button"
          aria-expanded={showQr}
          onClick={() => setShowQr((v) => !v)}
          className={`btn-secondary px-3 py-1.5 text-sm ${showQr ? 'border-brand text-brand' : ''}`}
        >
          <QrIcon className="h-4 w-4" />
          {t.my.qr}
        </button>
        <Link href={`/w/${wish.id}/manage`} className="btn-ghost ml-auto px-3 py-1.5 text-sm">
          <Settings2 className="h-4 w-4" />
          {t.wish.manage}
        </Link>
      </div>
      {showQr && link && (
        <div className="mt-3 flex flex-col items-center gap-3 rounded-xl bg-canvas p-4 sm:flex-row">
          <QrCode value={link} size={150} label={t.create.qrHint} />
          <div className="text-center sm:text-left">
            <p className="text-sm text-ink-2">{t.create.qrHint}</p>
            <a href={`/w/${wish.id}/poster?download=1`} download className="btn-primary mt-3 px-3 py-2 text-sm">
              <Download className="h-4 w-4" />
              {t.my.poster}
            </a>
          </div>
        </div>
      )}
    </li>
  );
}

function MyWishes() {
  const { t } = useLanguage();
  const m = t.my;
  const { userId, email, authFetch } = useAuth();
  const [wishes, setWishes] = useState<MyWish[] | null>(null);
  const [senders, setSenders] = useState(0);

  useEffect(() => {
    let alive = true;
    fetchJson<{ wishes: MyWish[]; senders30?: number }>('/api/my/wishes', { cache: 'no-store' }, authFetch)
      .then((d) => {
        if (!alive) return;
        setWishes(d.wishes);
        setSenders(d.senders30 ?? 0);
      })
      .catch(() => alive && setWishes([]));
    return () => {
      alive = false;
    };
  }, [userId, authFetch]);

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-[1fr_340px]">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">{m.title}</h1>
            <p className="mt-2 max-w-lg text-ink-2">{m.subtitle}</p>
            {email && <p className="mt-1 text-xs text-ink-3">{fmt(t.auth.signedInAs, { email })}</p>}
          </div>
          <Link href="/create" className="btn-primary">
            <Plus className="h-4 w-4" />
            {t.nav.createWish}
          </Link>
        </div>

        {senders >= POLICY.sendersWarn && (
          <div className="mt-6 flex gap-3 rounded-2xl border border-warn/30 bg-warn-soft p-4 text-sm">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warn" />
            <div>
              <p className="font-bold">{fmt(t.manage.sendersWarnTitle, { n: senders })}</p>
              <p className="mt-1 text-ink-2">{t.manage.sendersWarnText}</p>
            </div>
          </div>
        )}

        <div className="mt-8">
          {wishes === null ? (
            <div className="flex items-center gap-2 py-10 text-ink-3">
              <Spinner /> {t.common.loading}
            </div>
          ) : wishes.length === 0 ? (
            <div className="card border-dashed p-10 text-center text-ink-2">
              <p>{m.empty}</p>
              <Link href="/create" className="btn-primary mt-4">
                <Plus className="h-4 w-4" />
                {t.nav.createWish}
              </Link>
            </div>
          ) : (
            <ul className="space-y-3">
              {wishes.map((w) => (
                <WishRow key={w.id} wish={w} />
              ))}
            </ul>
          )}
        </div>
      </div>

      <aside className="space-y-4 lg:pt-[7.5rem]">
        <TelegramCard />
      </aside>
    </div>
  );
}

export default function MyPage() {
  const { t } = useLanguage();
  return (
    <AuthGate prompt={t.auth.gateMy}>
      <MyWishes />
    </AuthGate>
  );
}
