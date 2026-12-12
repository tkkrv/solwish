'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { fmt } from '@/i18n';
import { formatMoney } from '@/lib/money';
import { dateLocale } from '@/lib/client/format';
import { fetchJson } from '@/lib/client/errors';
import { useAuth } from '@/components/auth/AuthProvider';
import AuthGate from '@/components/auth/AuthGate';
import NotFoundCard from '@/components/NotFoundCard';
import Spinner from '@/components/ui/Spinner';
import type { Contribution, Wish } from '@/lib/types';

/**
 * Реестр подтверждённых подарков для печати или PDF (через «Печать → Сохранить как PDF»).
 * Пригодится, если банк или налоговая спросят, что это за переводы.
 */
function Report({ id }: { id: string }) {
  const { t, locale } = useLanguage();
  const r = t.report;
  const loc = dateLocale(locale);
  const { authFetch, userId } = useAuth();
  const [data, setData] = useState<{ wish: Wish; list: Contribution[] } | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetchJson<{ wish: Wish; isOwner: boolean }>(`/api/wishes/${id}`, { cache: 'no-store' }, authFetch),
      fetchJson<{ contributions: Contribution[] }>(`/api/wishes/${id}/contributions`, { cache: 'no-store' }, authFetch),
    ])
      .then(([w, c]) => alive && setData({ wish: w.wish, list: c.contributions.filter((x) => x.status === 'confirmed') }))
      .catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, [id, authFetch, userId]);

  if (data === undefined) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-ink-3">
        <Spinner /> {t.common.loading}
      </div>
    );
  }
  if (data === null) return <NotFoundCard kind="wish" />;
  const { wish, list } = data;
  const rows = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const total = rows.reduce((s, c) => s + c.amount, 0);
  const day = (iso: string) => new Date(iso).toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric' });

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/w/${wish.id}/manage`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
          <ArrowLeft className="h-4 w-4" />
          {t.manage.title}
        </Link>
        <button type="button" onClick={() => window.print()} className="btn-primary px-4 py-2 text-sm">
          <Printer className="h-4 w-4" />
          {r.print}
        </button>
      </div>

      <article className="card p-6 sm:p-8 print:border-0 print:shadow-none">
        <h1 className="text-2xl font-extrabold">{r.title}</h1>
        <p className="mt-2 text-sm text-ink-2">{fmt(r.subtitle, { title: wish.title, name: wish.creatorName || '—' })}</p>
        {rows.length > 0 && (
          <p className="mt-1 text-sm text-ink-3">
            {fmt(r.period, { from: day(rows[0].createdAt), to: day(rows[rows.length - 1].createdAt) })}
          </p>
        )}

        {rows.length === 0 ? (
          <p className="mt-6 text-ink-2">{r.empty}</p>
        ) : (
          <div className="mt-6 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-wider text-ink-3">
                  <th className="py-2 pr-3">{r.colDate}</th>
                  <th className="py-2 pr-3">{r.colFrom}</th>
                  <th className="py-2 pr-3">{r.colItem}</th>
                  <th className="py-2 pr-3 text-right">{r.colAmount}</th>
                  <th className="py-2">{r.colMessage}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-b border-line/60 align-top">
                    <td className="whitespace-nowrap py-2 pr-3">{day(c.createdAt)}</td>
                    <td className="py-2 pr-3">
                      {c.from || t.wish.anonymous}
                      {c.groupSize ? <span className="block text-xs text-ink-3">{fmt(t.manage.groupLabel, { n: c.groupSize })}</span> : null}
                    </td>
                    <td className="py-2 pr-3">{(c.itemId && wish.items.find((i) => i.id === c.itemId)?.title) || '—'}</td>
                    <td className="whitespace-nowrap py-2 pr-3 text-right font-mono">{formatMoney(c.amount, c.currency, loc)}</td>
                    <td className="py-2 text-ink-2">{c.msg}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-5 font-bold">{fmt(r.total, { total: formatMoney(total, wish.currency, loc), count: rows.length })}</p>
        <p className="mt-6 border-t border-line pt-3 text-xs text-ink-3">
          {fmt(r.footer, { date: new Date().toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' }) })}
        </p>
      </article>
    </div>
  );
}

export default function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t } = useLanguage();
  return (
    <AuthGate prompt={t.auth.gateManage}>
      <Report id={id} />
    </AuthGate>
  );
}
