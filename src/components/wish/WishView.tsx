'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Flag, Settings2 } from 'lucide-react';
import { SUPPORT_EMAIL } from '@/lib/config';
import WishSummary from '@/components/wish/WishSummary';
import ItemList from '@/components/wish/ItemList';
import ContributePanel from '@/components/wish/ContributePanel';
import GreetingWall from '@/components/wish/GreetingWall';
import { useAuth } from '@/components/auth/AuthProvider';
import { useToast } from '@/components/Toast';
import { useLanguage } from '@/i18n/LanguageProvider';
import { computeProgress } from '@/lib/progress';
import { fetchJson, humanizeError, jsonBody } from '@/lib/client/errors';
import { loadTokens, saveToken } from '@/lib/client/reservations';
import type { Contribution, ContributionsSummary, Reservation, Wish } from '@/lib/types';

type Data = ContributionsSummary & { reservations: Reservation[] };

/**
 * Страница вишлиста для друзей: прогресс, желания с бронью, форма подарка и стена открыток.
 * В демо-режиме данные приходят в props, а действия ничего не отправляют на сервер.
 */
export default function WishView({ wish, demoData }: { wish: Wish; demoData?: Data }) {
  const { t } = useLanguage();
  const toast = useToast();
  const { userId, authFetch } = useAuth();
  const demo = Boolean(demoData);
  const [data, setData] = useState<Data | null>(demoData ?? null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [itemId, setItemId] = useState('');
  const [tokens, setTokens] = useState<Record<string, string>>({});
  const [isOwner, setIsOwner] = useState(false);

  // Подарки и брони; обновляем раз в 30 секунд.
  useEffect(() => {
    if (demo) return;
    let alive = true;
    fetchJson<Data>(`/api/wishes/${wish.id}/gifts`, { cache: 'no-store' })
      .then((d) => {
        if (!alive) return;
        setData(d);
        setFailed(false);
      })
      .catch(() => alive && setFailed(true));
    const timer = setTimeout(() => setTick((n) => n + 1), 30_000);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [wish.id, tick, demo]);

  // Токены своих броней (после гидрации, из localStorage).
  useEffect(() => {
    if (demo) return;
    const id = window.setTimeout(() => setTokens(loadTokens(wish.id)), 0);
    return () => window.clearTimeout(id);
  }, [wish.id, demo]);

  // Владельцу — ссылка на управление.
  useEffect(() => {
    if (demo || !userId) return;
    let alive = true;
    fetchJson<{ isOwner: boolean }>(`/api/wishes/${wish.id}`, undefined, authFetch)
      .then((d) => alive && setIsOwner(d.isOwner))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [wish.id, userId, authFetch, demo]);

  const progress = useMemo(() => computeProgress(wish, data?.gifts ?? []), [wish, data]);
  const remaining = Math.max(wish.goal - progress.raised, 0);

  const onReserve = useCallback(
    async (item: string, name: string) => {
      try {
        if (demo) {
          await new Promise((r) => setTimeout(r, 400));
          setData((d) => d && { ...d, reservations: [...d.reservations, { itemId: item, name, createdAt: new Date().toISOString() }] });
          setTokens((s) => ({ ...s, [item]: 'demo' }));
        } else {
          const { token } = await fetchJson<{ token: string }>(`/api/wishes/${wish.id}/reservations`, {
            method: 'POST',
            ...jsonBody({ itemId: item, name }),
          });
          saveToken(wish.id, item, token);
          setTokens((s) => ({ ...s, [item]: token }));
          setTick((n) => n + 1);
        }
        toast(t.wish.reserveDone, 'success');
        return true;
      } catch (err) {
        toast(humanizeError(err, t));
        setTick((n) => n + 1);
        return false;
      }
    },
    [demo, wish.id, toast, t]
  );

  const onCancel = useCallback(
    async (item: string) => {
      try {
        if (!demo) {
          await fetchJson(`/api/wishes/${wish.id}/reservations?item=${item}&token=${encodeURIComponent(tokens[item] || '')}`, {
            method: 'DELETE',
          });
          saveToken(wish.id, item, null);
        }
        setTokens((s) => {
          const next = { ...s };
          delete next[item];
          return next;
        });
        setData((d) => d && { ...d, reservations: d.reservations.filter((r) => r.itemId !== item) });
      } catch (err) {
        toast(humanizeError(err, t));
      }
    },
    [demo, wish.id, tokens, toast, t]
  );

  const onChipIn = useCallback((item: string) => {
    setItemId(item);
    document.getElementById('gift')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const onSent = useCallback(
    (c: Contribution) => {
      // В демо подарок сразу «подтверждён» — видно, как появляется открытка.
      if (demo) setData((d) => d && { ...d, gifts: [c, ...d.gifts], count: d.count + 1, total: d.total + c.amount });
      else setTick((n) => n + 1);
    },
    [demo]
  );

  const wall = <GreetingWall gifts={data?.gifts ?? null} wish={wish} demo={demo} />;

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-[1fr_420px] lg:py-12">
      <div className="space-y-8">
        <WishSummary
          title={wish.title}
          description={wish.description}
          creatorName={wish.creatorName}
          iconUrl={wish.iconUrl}
          currency={wish.currency}
          goal={wish.goal}
          raised={progress.raised}
          count={progress.count}
          pending={data?.pending ?? 0}
          eventDate={wish.eventDate}
          closed={wish.closed}
          loading={!data && !failed}
        >
          {wish.items.length > 0 && (
            <ItemList
              wish={wish}
              perItem={progress.perItem}
              reservations={data?.reservations ?? []}
              myTokens={tokens}
              onReserve={onReserve}
              onCancel={onCancel}
              onChipIn={onChipIn}
            />
          )}
        </WishSummary>
        {failed && !data && <p className="rounded-xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn">{t.wish.loadError}</p>}
        <div className="hidden lg:block">{wall}</div>
      </div>

      <div className="lg:sticky lg:top-24 lg:self-start">
        <ContributePanel
          wish={wish}
          remaining={remaining}
          perItem={progress.perItem}
          itemId={itemId}
          onItemChange={setItemId}
          onSent={onSent}
          demo={demo}
        />
        <div className="mt-3 flex items-center justify-center gap-5 text-sm font-semibold text-ink-2">
          {isOwner && (
            <Link href={`/w/${wish.id}/manage`} className="inline-flex items-center gap-1.5 hover:text-brand">
              <Settings2 className="h-4 w-4" />
              {t.wish.manage}
            </Link>
          )}
          {!demo && !isOwner && (
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`SolWish report ${wish.id}`)}`}
              className="inline-flex items-center gap-1.5 text-xs text-ink-3 hover:text-ink"
            >
              <Flag className="h-3.5 w-3.5" />
              {t.wish.report}
            </a>
          )}
        </div>
      </div>

      <div className="lg:hidden">{wall}</div>
    </div>
  );
}
