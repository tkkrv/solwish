'use client';

import { Gamepad2, ImagePlus, Link2, Plus, Sparkles, Trash2 } from 'lucide-react';
import SteamPicker from '@/components/wish/SteamPicker';
import { PHONE_BANKS } from '@/lib/banks';
import { useCallback, useEffect, useRef, useState } from 'react';
import Spinner from '@/components/ui/Spinner';
import { cleanProductUrl, type ProductInfo } from '@/lib/product-parse';
import { useLanguage } from '@/i18n/LanguageProvider';
import { fmt } from '@/i18n';
import { LIMITS } from '@/lib/config';
import { COVER_PRESETS } from '@/lib/covers';
import { CURRENCY_SYMBOL, formatMoney } from '@/lib/money';
import { dateLocale } from '@/lib/client/format';
import { normalizeCard, normalizePhone } from '@/lib/validation';
import { CURRENCIES, type Currency, type Payout } from '@/lib/types';

/** Общие части формы создания и управления вишлистом. */

export interface DraftItem {
  key: string;
  id?: string;
  title: string;
  goal: string;
  url: string;
}

type LookupState = { status: 'idle' | 'loading' | 'ok' | 'title' | 'urlTitle' | 'currency' | 'fail'; currency?: string };

export const emptyItem = (): DraftItem => ({ key: `n${Date.now()}${Math.random().toString(36).slice(2, 6)}`, title: '', goal: '', url: '' });

export const itemsTotal = (items: DraftItem[]) => items.reduce((s, i) => s + (Number(i.goal) > 0 ? Number(i.goal) : 0), 0);

const URL_RE = /^https?:\/\/\S+$/i;
export const itemInvalid = (i: DraftItem) => !i.title.trim() || !(Number(i.goal) > 0) || (i.url.trim() !== '' && !URL_RE.test(i.url.trim()));

export function CurrencySelect({ value, onChange }: { value: Currency; onChange: (c: Currency) => void }) {
  const { t } = useLanguage();
  return (
    <div role="group" aria-label={t.create.fCurrency} className="flex rounded-xl bg-canvas p-0.5">
      {CURRENCIES.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={value === c}
          onClick={() => onChange(c)}
          className={`rounded-[10px] px-3 py-1.5 text-xs font-semibold transition ${value === c ? 'bg-surface text-ink shadow-sm' : 'text-ink-2'}`}
        >
          {CURRENCY_SYMBOL[c]} {c}
        </button>
      ))}
    </div>
  );
}

export function ItemsEditor({
  items,
  setItems,
  currency,
  showErrors,
}: {
  items: DraftItem[];
  setItems: (fn: (items: DraftItem[]) => DraftItem[]) => void;
  currency: Currency;
  showErrors: boolean;
}) {
  const { t, locale } = useLanguage();
  const c = t.create;
  const total = itemsTotal(items);
  const update = (key: string, patch: Partial<DraftItem>) => setItems((l) => l.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const [lookup, setLookup] = useState<Record<string, LookupState>>({});
  const asked = useRef<Record<string, string>>({});
  /** Что подставили из ссылки: при удалении или замене ссылки стираем только это, ручные правки не трогаем. */
  const autoFilled = useRef<Record<string, { title?: string; goal?: string }>>({});
  const [steamOpen, setSteamOpen] = useState(false);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  /** Ссылка на товар → название и цена (только в пустые поля, вписанное руками не трогаем). */
  const fetchProduct = useCallback(
    async (key: string, url: string) => {
      if (!URL_RE.test(url) || asked.current[key] === url) return;
      asked.current[key] = url;
      setLookup((s) => ({ ...s, [key]: { status: 'loading' } }));
      try {
        const res = await fetch(`/api/product?url=${encodeURIComponent(url)}&currency=${currency}`);
        if (!res.ok) throw new Error(String(res.status));
        const { product } = (await res.json()) as { product: ProductInfo };
        if (asked.current[key] !== url) return;
        const priceFits = Boolean(product.price) && (!product.currency || product.currency === currency);
        const cur = itemsRef.current.find((x) => x.key === key);
        const prev = autoFilled.current[key] ?? {};
        // Поле «свободно», если пустое или в нём ещё значение от прошлой ссылки.
        const titleFree = cur && (!cur.title.trim() || cur.title === prev.title);
        const goalFree = cur && (!cur.goal || cur.goal === prev.goal);
        const patch: Partial<DraftItem> = {};
        if (titleFree) patch.title = product.title ? product.title.slice(0, LIMITS.itemTitleMax) : '';
        if (goalFree) patch.goal = priceFits ? String(Math.round(product.price!)) : '';
        autoFilled.current[key] = {
          title: titleFree ? patch.title || undefined : prev.title,
          goal: goalFree ? patch.goal || undefined : prev.goal,
        };
        setItems((l) => l.map((x) => (x.key === key ? { ...x, ...patch } : x)));
        setLookup((s) => ({
          ...s,
          [key]: {
            status: priceFits ? 'ok' : product.price && !priceFits ? 'currency' : product.title ? (product.source === 'url' ? 'urlTitle' : 'title') : 'fail',
            currency: product.currency ?? undefined,
          },
        }));
      } catch {
        if (asked.current[key] === url) setLookup((s) => ({ ...s, [key]: { status: 'fail' } }));
      }
    },
    [currency, setItems]
  );

  const onUrl = (key: string, typed: string) => {
    // «kaspi.kz/shop/…» без https:// и рекламные метки (utm, gclid) — приводим в порядок сразу.
    const url = typed.length - (items.find((x) => x.key === key)?.url.length ?? 0) > 8 ? cleanProductUrl(typed) : typed;
    update(key, { url });
    clearTimeout(timers.current[key]);
    const v = cleanProductUrl(url);
    if (!URL_RE.test(v)) {
      setLookup((s) => ({ ...s, [key]: { status: 'idle' } }));
      if (!v) {
        // Ссылку стёрли — убираем то, что из неё подставили (если человек это не менял).
        const prev = autoFilled.current[key];
        const cur = items.find((x) => x.key === key);
        if (prev && cur) {
          const patch: Partial<DraftItem> = { url: '' };
          if (prev.title && cur.title === prev.title) patch.title = '';
          if (prev.goal && cur.goal === prev.goal) patch.goal = '';
          update(key, patch);
        }
        delete autoFilled.current[key];
        delete asked.current[key];
      }
      return;
    }
    timers.current[key] = setTimeout(() => {
      if (v !== url) update(key, { url: v });
      fetchProduct(key, v);
    }, 800);
  };

  return (
    <div className="space-y-3">
      {items.map((it, idx) => {
        const bad = showErrors && itemInvalid(it);
        const lk = lookup[it.key]?.status ?? 'idle';
        return (
          <div key={it.key} className={`space-y-2 rounded-2xl border p-3 ${bad ? 'border-danger/40' : 'border-line'}`}>
            <div>
              <div className="relative">
                {lk === 'loading' ? (
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand">
                    <Spinner />
                  </span>
                ) : (
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
                )}
                <input
                  aria-label={c.itemUrl}
                  type="url"
                  inputMode="url"
                  className={`input py-2 pl-9 text-sm ${bad && it.url.trim() && !URL_RE.test(it.url.trim()) ? 'input-error' : ''}`}
                  value={it.url}
                  maxLength={LIMITS.urlMax}
                  placeholder={c.itemUrlAuto}
                  onChange={(e) => onUrl(it.key, e.target.value)}
                />
              </div>
              {lk !== 'idle' && lk !== 'loading' && (
                <p className={`mt-1 inline-flex items-center gap-1 text-xs font-medium ${lk === 'ok' ? 'text-mint' : 'text-ink-3'}`}>
                  {lk === 'ok' && <Sparkles className="h-3.5 w-3.5" />}
                  {lk === 'ok'
                    ? c.autoOk
                    : lk === 'urlTitle'
                      ? c.autoFromUrl
                      : lk === 'title'
                      ? c.autoTitleOnly
                      : lk === 'currency'
                        ? fmt(c.autoCurrency, { currency: lookup[it.key]?.currency ?? '' })
                        : c.autoFail}
                </p>
              )}
            </div>
            {/* На телефоне название на всю ширину, цена — строкой ниже. */}
            <div className="flex flex-wrap gap-2 sm:flex-nowrap">
              <input
                aria-label={`${c.itemTitlePh} ${idx + 1}`}
                className={`input min-w-0 basis-full sm:basis-0 sm:flex-1 ${bad && !it.title.trim() ? 'input-error' : ''}`}
                value={it.title}
                maxLength={LIMITS.itemTitleMax}
                placeholder={c.itemTitlePh}
                onChange={(e) => update(it.key, { title: e.target.value })}
              />
              <div className="relative min-w-0 flex-1 sm:w-36 sm:flex-none">
                <input
                  aria-label={c.itemPrice}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={0}
                  className={`input pr-8 font-mono ${bad && !(Number(it.goal) > 0) ? 'input-error' : ''}`}
                  value={it.goal}
                  placeholder={c.itemPrice}
                  onChange={(e) => update(it.key, { goal: e.target.value })}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-3">
                  {CURRENCY_SYMBOL[currency]}
                </span>
              </div>
              <button
                type="button"
                aria-label={c.removeItem}
                disabled={items.length <= 1}
                onClick={() => setItems((l) => l.filter((x) => x.key !== it.key))}
                className="btn-ghost px-2.5"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        );
      })}
      {steamOpen && (
        <SteamPicker
          currency={currency}
          onClose={() => setSteamOpen(false)}
          onPick={(g) => {
            const goal = g.price && g.currency === currency ? String(g.price) : '';
            const picked = { title: g.name.slice(0, LIMITS.itemTitleMax), goal, url: g.url };
            setItems((l) => {
              const empty = l.find((x) => !x.title.trim() && !x.goal && !x.url.trim());
              if (empty) return l.map((x) => (x.key === empty.key ? { ...x, ...picked } : x));
              return l.length < LIMITS.itemsMax ? [...l, { ...emptyItem(), ...picked }] : l;
            });
            setSteamOpen(false);
          }}
        />
      )}
      {items.length < LIMITS.itemsMax && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <button
            type="button"
            onClick={() => setItems((l) => [...l, emptyItem()])}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-strong"
          >
            <Plus className="h-4 w-4" />
            {c.addItem}
          </button>
          {!steamOpen && (
            <button
              type="button"
              onClick={() => setSteamOpen(true)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-strong"
            >
              <Gamepad2 className="h-4 w-4" />
              {c.steamAdd}
            </button>
          )}
        </div>
      )}
      {total > 0 && <p className="text-sm font-semibold">{fmt(c.total, { total: formatMoney(total, currency, dateLocale(locale)) })}</p>}
    </div>
  );
}

export interface DraftPayout {
  kaspi: string;
  banks: string[];
  card: string;
  holder: string;
  note: string;
}

export const draftPayout = (p?: Payout): DraftPayout => ({
  kaspi: p?.kaspi ?? '',
  banks: p?.banks ?? [],
  card: p?.card ?? '',
  holder: p?.holder ?? '',
  note: p?.note ?? '',
});

/** Ошибки реквизитов: те же правила, что на сервере (validation.payoutSchema). */
export function payoutErrors(p: DraftPayout): Set<'kaspi' | 'card' | 'required'> {
  const bad = new Set<'kaspi' | 'card' | 'required'>();
  if (p.kaspi.trim() && !normalizePhone(p.kaspi)) bad.add('kaspi');
  if (p.card.trim() && !normalizeCard(p.card)) bad.add('card');
  if (!p.kaspi.trim() && !p.card.trim() && !p.note.trim()) bad.add('required');
  return bad;
}

export function PayoutFields({
  value,
  onChange,
  showErrors,
}: {
  value: DraftPayout;
  onChange: (p: DraftPayout) => void;
  showErrors: boolean;
}) {
  const { t } = useLanguage();
  const c = t.create;
  const errs = showErrors ? payoutErrors(value) : new Set<string>();
  const set = (k: keyof DraftPayout) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value });

  const [otherOpen, setOtherOpen] = useState(Boolean(value.card || value.note));
  const toggleBank = (id: string) =>
    onChange({ ...value, banks: value.banks.includes(id) ? value.banks.filter((b) => b !== id) : [...value.banks, id] });
  const other = otherOpen || Boolean(value.card || value.note) || errs.has('card');

  return (
    <fieldset className="space-y-4">
      <div>
        <legend className="text-base font-bold">{c.payoutTitle}</legend>
        <p className="mt-0.5 text-sm text-ink-2">{c.payoutHint}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="p-kaspi" className="field-label">
            {c.fKaspi}
          </label>
          <input
            id="p-kaspi"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            className={`input font-mono ${errs.has('kaspi') || errs.has('required') ? 'input-error' : ''}`}
            value={value.kaspi}
            maxLength={LIMITS.payoutMax}
            placeholder={c.fKaspiPh}
            onChange={set('kaspi')}
          />
          {errs.has('kaspi') && <p className="mt-1 text-xs font-semibold text-danger">{c.errPhone}</p>}
        </div>
        <div>
          <label htmlFor="p-holder" className="field-label">
            <span>
              {c.fHolder} <span className="font-normal text-ink-3">· {t.common.optional}</span>
            </span>
          </label>
          <input
            id="p-holder"
            className="input"
            value={value.holder}
            maxLength={LIMITS.nameMax * 2}
            placeholder={c.fHolderPh}
            onChange={set('holder')}
          />
        </div>
      </div>

      <div role="group" aria-label={c.banksLabel}>
        <p className="mb-2 text-sm font-semibold">
          {c.banksLabel} <span className="font-normal text-ink-3">· {t.common.optional}</span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {PHONE_BANKS.map((b) => {
            const on = value.banks.includes(b.id);
            return (
              <button
                key={b.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleBank(b.id)}
                className={`rounded-full border px-3 py-1 text-sm font-semibold transition ${
                  on ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink'
                }`}
              >
                {b.label}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-ink-3">{c.banksHint}</p>
      </div>

      {other ? (
        <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
          <div>
            <label htmlFor="p-card" className="field-label">
              {c.fCard}
            </label>
            <input
              id="p-card"
              inputMode="numeric"
              autoComplete="off"
              className={`input font-mono ${errs.has('card') ? 'input-error' : ''}`}
              value={value.card}
              maxLength={LIMITS.payoutMax}
              placeholder={c.fCardPh}
              onChange={set('card')}
            />
            {errs.has('card') && <p className="mt-1 text-xs font-semibold text-danger">{c.errCard}</p>}
          </div>
          <div>
            <label htmlFor="p-note" className="field-label">
              {c.fNote}
            </label>
            <input
              id="p-note"
              className="input"
              value={value.note}
              maxLength={LIMITS.noteMax}
              placeholder={c.fNotePh}
              onChange={set('note')}
            />
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOtherOpen(true)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink"
        >
          <Plus className="h-4 w-4" />
          {c.otherWays}
        </button>
      )}
      {errs.has('required') && <p className="text-sm font-semibold text-danger">{c.errPayout}</p>}
      <p className="text-xs text-ink-3">{c.payoutPublic}</p>
    </fieldset>
  );
}

export const payoutBody = (p: DraftPayout) => ({
  kaspi: p.kaspi.trim(),
  banks: p.kaspi.trim() ? p.banks : [],
  card: p.card.trim(),
  holder: p.holder.trim(),
  note: p.note.trim(),
});

export function CoverPicker({ value, onChange, showError }: { value: string; onChange: (v: string) => void; showError: boolean }) {
  const { t } = useLanguage();
  const c = t.create;
  const isPreset = COVER_PRESETS.some((p) => value.endsWith(p.path));
  const [custom, setCustom] = useState(!isPreset);
  return (
    <fieldset>
      <legend className="field-label">{c.fCover}</legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8 lg:grid-cols-4 xl:grid-cols-8">
        {COVER_PRESETS.map((p) => {
          const active = !custom && value.endsWith(p.path);
          return (
            <button
              key={p.key}
              type="button"
              aria-label={p.key}
              aria-pressed={active}
              onClick={() => {
                setCustom(false);
                onChange(p.path);
              }}
              className={`overflow-hidden rounded-xl border-2 transition ${
                active ? 'border-brand ring-4 ring-brand-soft' : 'border-transparent hover:border-line-strong'
              }`}
            >
              <img src={p.path} alt="" className="aspect-square w-full object-cover" />
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => setCustom((v) => !v)}
        className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink"
      >
        <ImagePlus className="h-4 w-4" />
        {c.coverCustom}
      </button>
      {custom && (
        <div className="mt-2">
          <input
            type="url"
            className={`input ${showError ? 'input-error' : ''}`}
            value={isPreset ? '' : value}
            placeholder={c.coverCustomPh}
            onChange={(e) => onChange(e.target.value.trim())}
          />
          <p className="mt-1 text-xs text-ink-3">{c.coverCustomHint}</p>
        </div>
      )}
    </fieldset>
  );
}

export const coverInvalid = (v: string) =>
  !COVER_PRESETS.some((p) => p.path === v) && !/^https:\/\/\S+$/i.test(v);
