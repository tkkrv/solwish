'use client';

import Link from 'next/link';
import { BadgeCheck, Clock, Gift, ImageDown } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { fmt } from '@/i18n';
import { formatMoney } from '@/lib/money';
import { dateLocale } from '@/lib/client/format';
import { useLocationHref } from '@/lib/client/hooks';
import ShareRow from '@/components/ui/ShareRow';
import type { Contribution, Wish } from '@/lib/types';

export default function CardView({ card, wish }: { card: Contribution; wish: Wish }) {
  const { t, locale } = useLanguage();
  const c = t.card;
  const loc = dateLocale(locale);
  const url = useLocationHref();
  const to = wish.creatorName || wish.title;
  const fromName = card.anonymous ? t.wish.anonymousLabel : card.from || t.wish.anonymous;
  const item = card.itemId ? wish.items.find((i) => i.id === card.itemId) : null;
  const confirmed = card.status === 'confirmed';
  const date = new Date(card.createdAt).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <article className="relative overflow-hidden rounded-[1.75rem] bg-sol-gradient p-[2px] shadow-pop">
        <div className="rounded-[calc(1.75rem-2px)] bg-surface p-7 sm:p-9">
          <div className="flex items-center justify-between gap-3">
            {confirmed ? (
              <span className="chip border-mint/30 bg-mint-soft text-mint">
                <BadgeCheck className="h-3.5 w-3.5" />
                {c.confirmed}
              </span>
            ) : (
              <span className="chip text-ink-3">
                <Clock className="h-3.5 w-3.5" />
                {fmt(c.pending, { name: to })}
              </span>
            )}
            <Gift className="h-6 w-6 shrink-0 text-brand" />
          </div>

          <p className="mt-8 text-sm font-semibold uppercase tracking-wider text-ink-3">{c.to}</p>
          <p className="text-2xl font-extrabold tracking-tight">{to}</p>
          <p className="mt-0.5 text-ink-2">{item ? `${wish.title} · ${item.title}` : wish.title}</p>

          <blockquote className="my-8 whitespace-pre-line break-words text-2xl font-semibold leading-snug text-ink">
            {card.hidden ? <span className="text-base font-medium text-ink-3">{t.wish.hiddenMsg}</span> : card.msg ? `“${card.msg}”` : '🎁'}
          </blockquote>

          <dl className="grid grid-cols-2 gap-4 border-t border-line pt-5 text-sm">
            <div>
              <dt className="text-ink-3">{c.from}</dt>
              <dd className="font-semibold">{fromName}</dd>
              {card.groupSize ? <dd className="text-xs text-ink-3">{fmt(t.wish.groupGift, { n: card.groupSize })}</dd> : null}
            </div>
            <div className="text-right">
              <dt className="text-ink-3">{c.amount}</dt>
              <dd className="font-mono font-semibold text-mint">+{formatMoney(card.amount, card.currency, loc)}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-ink-3">{c.date}</dt>
              <dd className="font-semibold">{date}</dd>
            </div>
          </dl>
        </div>
      </article>

      <div className="mt-6 grid gap-2">
        <a href={`/card/${card.id}/story`} download={`solwish-card-${card.id.slice(0, 8)}.png`} className="btn-secondary">
          <ImageDown className="h-4 w-4" />
          {c.storyDownload}
        </a>
        <Link href={`/w/${wish.id}`} className="btn-primary">
          {c.openWish}
        </Link>
        <Link href="/create" className="btn-ghost">
          {c.makeOwn}
        </Link>
      </div>
      {url && (
        <div className="mt-5">
          <ShareRow url={url} text={`🎁 ${card.msg && !card.hidden ? card.msg.slice(0, 100) : 'SolWish'}`} />
        </div>
      )}
    </div>
  );
}
