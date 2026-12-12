'use client';

import { useEffect, useState } from 'react';
import { Gamepad2, Search, X } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { formatMoney } from '@/lib/money';
import { dateLocale } from '@/lib/client/format';
import Spinner from '@/components/ui/Spinner';
import type { Currency } from '@/lib/types';

export interface SteamGame {
  id: number;
  name: string;
  price: number | null;
  currency: string | null;
  image: string;
  url: string;
}

/** Поиск игры в Steam: выбрали — подарок с названием, ценой и ссылкой добавлен в список. */
export default function SteamPicker({ currency, onPick, onClose }: { currency: Currency; onPick: (g: SteamGame) => void; onClose: () => void }) {
  const { t, locale } = useLanguage();
  const c = t.create;
  const [q, setQ] = useState('');
  const [games, setGames] = useState<SteamGame[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let alive = true;
    const id = window.setTimeout(async () => {
      setBusy(true);
      setFailed(false);
      try {
        const res = await fetch(`/api/steam/search?q=${encodeURIComponent(term)}&currency=${currency}`);
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { games: SteamGame[] };
        if (alive) setGames(data.games);
      } catch {
        if (alive) {
          setGames([]);
          setFailed(true);
        }
      } finally {
        if (alive) setBusy(false);
      }
    }, 400);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [q, currency]);

  const shown = q.trim().length >= 2 ? games : null;

  return (
    <div className="rounded-2xl border border-brand/30 bg-brand-soft/30 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-bold">
          <Gamepad2 className="h-4 w-4 text-brand" />
          {c.steamTitle}
        </p>
        <button type="button" aria-label={t.common.close} onClick={onClose} className="text-ink-3 hover:text-ink">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3">
          {busy ? <Spinner /> : <Search className="h-4 w-4" />}
        </span>
        <input
          autoFocus
          aria-label={c.steamSearch}
          className="input py-2 pl-9 text-sm"
          value={q}
          maxLength={80}
          placeholder={c.steamSearch}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {shown && (
        <ul className="mt-2 max-h-80 space-y-1 overflow-y-auto">
          {shown.map((g) => (
            <li key={g.id}>
              <button
                type="button"
                onClick={() => onPick(g)}
                className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-2 text-left transition hover:border-brand"
              >
                {g.image ? (
                  <img src={g.image} alt="" className="h-9 w-24 shrink-0 rounded-md object-cover" />
                ) : (
                  <span className="h-9 w-24 shrink-0 rounded-md bg-canvas" />
                )}
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{g.name}</span>
                <span className="shrink-0 font-mono text-xs font-semibold text-ink-2">
                  {g.price && g.currency === currency ? formatMoney(g.price, currency, dateLocale(locale)) : c.steamNoPrice}
                </span>
              </button>
            </li>
          ))}
          {!busy && shown.length === 0 && <li className="px-1 py-2 text-sm text-ink-3">{failed ? c.steamError : c.steamEmpty}</li>}
        </ul>
      )}
    </div>
  );
}
