'use client';

import Link from 'next/link';
import { ArrowRight, FlaskConical } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import WishView from '@/components/wish/WishView';
import type { Contribution, Wish } from '@/lib/types';

/**
 * Демо без входа и без денег: пример вишлиста глазами друзей.
 * Бронь, AI-помощник открытки и шаги подарка работают, но ничего не сохраняется.
 */
export default function DemoPage() {
  const { t, locale } = useLanguage();
  const d = t.demo;
  const now = Date.UTC(2026, 0, 15);

  const wish: Wish = {
    id: 'wish_demo',
    title: d.wishTitle,
    description: d.wishDesc,
    iconUrl: '/covers/music.jpg',
    creatorName: d.wishFor,
    createdAt: null,
    eventDate: null,
    currency: 'KZT',
    goal: 250_000,
    items: [
      { id: 'i1', title: d.items[0], goal: 150_000, url: 'https://kaspi.kz/shop/' },
      { id: 'i2', title: d.items[1], goal: 80_000 },
      { id: 'i3', title: d.items[2], goal: 20_000 },
    ],
    closed: false,
    autoClosed: false,
    payout: { kaspi: '+7 700 000 00 00', banks: ['kaspi', 'halyk', 'freedom'], holder: `${d.wishFor} T.` },
  };

  const gifts: Contribution[] = d.gifts.map((msg, i) => ({
    id: `demo-${i}`,
    wishId: wish.id,
    itemId: i === 2 ? 'i2' : 'i1',
    amount: [30_000, 20_000, 15_000][i],
    currency: 'KZT',
    from: d.givers[i],
    msg,
    anonymous: false,
    groupSize: i === 1 ? 6 : null,
    status: 'confirmed',
    createdAt: new Date(now - 3_600_000 * (i + 2)).toISOString(),
  }));

  return (
    <div>
      <div className="mx-auto max-w-6xl px-4 pt-8">
        <div className="flex flex-col gap-3 rounded-2xl border border-brand/20 bg-brand-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
            <div>
              <p className="font-bold text-brand">{d.banner}</p>
              <p className="text-sm text-ink-2">{d.bannerDesc}</p>
            </div>
          </div>
          <Link href="/create" className="btn-primary shrink-0 px-4 py-2 text-sm">
            {d.createOwn}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
      <WishView
        key={locale}
        wish={wish}
        demoData={{
          gifts,
          count: gifts.length,
          total: gifts.reduce((s, g) => s + g.amount, 0),
          pending: 1,
          reservations: [{ itemId: 'i3', name: d.reservedBy, createdAt: new Date(now).toISOString() }],
        }}
      />
    </div>
  );
}
