'use client';

import Link from 'next/link';
import { Gift, MessageCircle } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { fmt } from '@/i18n';
import { dateLocale } from '@/lib/client/format';
import { formatMoney } from '@/lib/money';
import type { Contribution, Wish } from '@/lib/types';

/** Стена открыток: только подарки, подтверждённые получателем. Суммы — только владельцу. */
export default function GreetingWall({
  gifts,
  wish,
  demo = false,
  amounts = null,
}: {
  gifts: Contribution[] | null;
  wish: Wish;
  /** Суммы видит только владелец вишлиста: id подарка → сумма. Остальным суммы не показываем. */
  amounts?: Record<string, number> | null;
  /** На демо-странице открытки не настоящие — ссылки ведут к форме подарка. */
  demo?: boolean;
}) {
  const { t, locale } = useLanguage();
  const loc = dateLocale(locale);

  return (
    <section>
      <h2 className="mb-4 flex items-center gap-2 text-xl font-extrabold tracking-tight">
        <MessageCircle className="h-5 w-5 text-brand" />
        {t.wish.wallTitle}
        {gifts && gifts.length > 0 && <span className="chip">{gifts.length}</span>}
      </h2>

      {gifts === null ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="card h-28 animate-pulse bg-surface/60" />
          ))}
        </div>
      ) : gifts.length === 0 ? (
        <div className="card border-dashed p-8 text-center text-ink-2">{t.wish.wallEmpty}</div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {gifts.map((g) => (
            <li key={g.id}>
              <Link
                href={demo ? '#gift' : `/card/${g.id}`}
                className="card flex h-full flex-col p-4 transition hover:-translate-y-0.5 hover:shadow-pop"
              >
                <p className="flex-1 whitespace-pre-line break-words leading-snug text-ink">
                  {g.hidden ? <span className="text-sm text-ink-3">{t.wish.hiddenMsg}</span> : g.msg ? `“${g.msg}”` : '🎁'}
                </p>
                <div className="mt-3 flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-semibold text-ink-2">
                    {fmt(t.wish.from, { name: g.anonymous ? t.wish.anonymousLabel : g.from || t.wish.anonymous })}
                    {g.groupSize ? <span className="font-normal text-ink-3"> · {fmt(t.wish.groupGift, { n: g.groupSize })}</span> : null}
                  </span>
                  {amounts?.[g.id] ? (
                    <span className="shrink-0 font-mono font-semibold text-mint">+{formatMoney(amounts[g.id], g.currency, loc)}</span>
                  ) : null}
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-xs text-ink-3">
                  <span className="inline-flex min-w-0 items-center gap-1">
                    {g.itemId && <Gift className="h-3.5 w-3.5 shrink-0" />}
                    <span className="truncate">{(g.itemId && wish.items.find((i) => i.id === g.itemId)?.title) || ''}</span>
                  </span>
                  <span className="shrink-0">{new Date(g.createdAt).toLocaleDateString(loc, { day: 'numeric', month: 'short' })}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
