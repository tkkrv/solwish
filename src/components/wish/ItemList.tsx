'use client';

import { useState } from 'react';
import { BookmarkCheck, CircleCheck, ExternalLink, Gift, HandCoins, ShoppingBag, X } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { fmt } from '@/i18n';
import { LIMITS } from '@/lib/config';
import { formatMoney } from '@/lib/money';
import { dateLocale } from '@/lib/client/format';
import { checkText } from '@/lib/moderation';
import Progress from '@/components/ui/Progress';
import Spinner from '@/components/ui/Spinner';
import type { Reservation, Wish } from '@/lib/types';

/** Ссылку на товар показываем только для http(s), подпись — домен. */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Список желаний: цена, сколько собрано, ссылка на товар и одна кнопка «Подарить»:
 * «Куплю сам(а)» — бронь (никто не купит второй такой же), «Переведу деньги» — форма перевода с этим подарком.
 * Бронь отменяет тот, кто бронировал (токен в его браузере), или владелец.
 */
export default function ItemList({
  wish,
  perItem,
  reservations,
  myTokens,
  onReserve,
  onCancel,
  onChipIn,
}: {
  wish: Wish;
  perItem: Record<string, number>;
  reservations: Reservation[];
  myTokens: Record<string, string>;
  onReserve: (itemId: string, name: string) => Promise<boolean>;
  onCancel: (itemId: string) => Promise<void>;
  onChipIn: (itemId: string) => void;
}) {
  const { t, locale } = useLanguage();
  const w = t.wish;
  const money = (v: number) => formatMoney(v, wish.currency, dateLocale(locale));
  const [openId, setOpenId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [choice, setChoice] = useState<'buy' | null>(null);
  const nameCheck = checkText(name);

  const submit = async (e: React.FormEvent, itemId: string) => {
    e.preventDefault();
    if (!name.trim() || !nameCheck.ok) return;
    setBusy(itemId);
    const ok = await onReserve(itemId, name.trim());
    setBusy(null);
    if (ok) setOpenId(null);
  };

  return (
    <div id="wish-items" className="scroll-mt-24 border-t border-line pt-4">
      <p className="mb-3 text-sm font-bold">{w.itemsTitle}</p>
      <ul className="space-y-3">
        {wish.items.map((it) => {
          const raised = perItem[it.id] ?? 0;
          const res = reservations.find((r) => r.itemId === it.id);
          const mine = Boolean(res && myTokens[it.id]);
          const host = it.url ? hostOf(it.url) : '';
          // На подарок уже собрали всю сумму — больше не предлагаем дарить, чтобы не переводили лишнее.
          const funded = it.goal > 0 && raised >= it.goal;
          return (
            <li key={it.id} className={`rounded-2xl border p-3.5 ${res ? 'border-line bg-canvas' : 'border-line'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-semibold">{it.title}</p>
                  {host && (
                    <a
                      href={it.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs font-semibold text-brand hover:text-brand-strong"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{host}</span>
                    </a>
                  )}
                </div>
                <span className="shrink-0 font-mono text-sm font-semibold">{money(it.goal)}</span>
              </div>

              {raised > 0 && (
                <div className="mt-2.5">
                  <Progress value={it.goal > 0 ? raised / it.goal : 0} />
                  <p className="mt-1 text-xs font-semibold text-ink-3">
                    {fmt(w.itemRaised, { raised: money(raised), goal: money(it.goal) })}
                  </p>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {funded && !res ? (
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-mint">
                    <CircleCheck className="h-4 w-4" />
                    {w.funded}
                  </span>
                ) : res ? (
                  <>
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-mint">
                      <BookmarkCheck className="h-4 w-4 shrink-0" />
                      <span className="truncate">{mine ? w.reservedByYou : fmt(w.reserved, { name: res.name })}</span>
                    </span>
                    {mine && (
                      <button
                        type="button"
                        disabled={busy === it.id}
                        onClick={async () => {
                          setBusy(it.id);
                          await onCancel(it.id);
                          setBusy(null);
                        }}
                        className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-ink-3 hover:text-ink"
                      >
                        {busy === it.id ? <Spinner /> : <X className="h-3.5 w-3.5" />}
                        {w.unreserve}
                      </button>
                    )}
                  </>
                ) : (
                  !wish.closed &&
                  openId !== it.id && (
                    <button
                      type="button"
                      aria-expanded={false}
                      onClick={() => {
                        setOpenId(it.id);
                        setChoice(null);
                      }}
                      className="btn-secondary px-4 py-1.5 text-sm"
                    >
                      <Gift className="h-4 w-4" />
                      {w.give}
                    </button>
                  )
                )}
              </div>

              {openId === it.id && !res && (
                <div className="mt-3 rounded-xl bg-canvas p-3">
                  {choice !== 'buy' ? (
                    <>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="text-sm font-bold">{w.giveHow}</p>
                        <button
                          type="button"
                          aria-label={t.common.close}
                          onClick={() => setOpenId(null)}
                          className="text-ink-3 hover:text-ink"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setChoice('buy')}
                          className="rounded-xl border border-line bg-surface p-3 text-left transition hover:border-brand"
                        >
                          <span className="flex items-center gap-1.5 text-sm font-bold">
                            <ShoppingBag className="h-4 w-4 text-brand" />
                            {w.giveBuy}
                          </span>
                          <span className="mt-0.5 block text-xs text-ink-2">{w.giveBuyHint}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenId(null);
                            onChipIn(it.id);
                          }}
                          className="rounded-xl border border-line bg-surface p-3 text-left transition hover:border-brand"
                        >
                          <span className="flex items-center gap-1.5 text-sm font-bold">
                            <HandCoins className="h-4 w-4 text-brand" />
                            {w.giveMoney}
                          </span>
                          <span className="mt-0.5 block text-xs text-ink-2">{w.giveMoneyHint}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <form onSubmit={(e) => submit(e, it.id)} className="space-y-2">
                      <p className="text-xs text-ink-2">{w.reserveHint}</p>
                      <label htmlFor={`res-${it.id}`} className="sr-only">
                        {w.reserveName}
                      </label>
                      <div className="flex gap-2">
                        <input
                          id={`res-${it.id}`}
                          autoFocus
                          className={`input min-w-0 flex-1 py-2 ${!nameCheck.ok ? 'input-error' : ''}`}
                          maxLength={LIMITS.nameMax}
                          value={name}
                          placeholder={w.reserveName}
                          onChange={(e) => setName(e.target.value)}
                        />
                        <button type="submit" disabled={!name.trim() || !nameCheck.ok || busy === it.id} className="btn-primary px-4 py-2 text-sm">
                          {busy === it.id ? <Spinner /> : <BookmarkCheck className="h-4 w-4" />}
                          {w.reserveCta}
                        </button>
                      </div>
                      <button type="button" onClick={() => setChoice(null)} className="text-xs font-semibold text-ink-3 hover:text-ink">
                        ← {w.giveBack}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
