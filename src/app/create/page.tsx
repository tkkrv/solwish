'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronDown, CircleCheck, Download, Gift, Mail, Settings2, Share2 } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { fmt } from '@/i18n';
import { DEFAULT_COVER } from '@/lib/covers';
import { LIMITS } from '@/lib/config';
import { goalLimits } from '@/lib/validation';
import { ApiError, fetchJson, humanizeError, jsonBody } from '@/lib/client/errors';
import { celebrate } from '@/lib/client/confetti';
import { CURRENCY_SYMBOL, DEFAULT_CURRENCY } from '@/lib/money';
import type { Currency, Wish } from '@/lib/types';
import type { DraftPayout } from '@/components/wish/editor';
import { useClearToasts, useToast } from '@/components/Toast';
import { useAuth } from '@/components/auth/AuthProvider';
import LoginForm from '@/components/auth/LoginForm';
import WishSummary from '@/components/wish/WishSummary';
import {
  CoverPicker,
  CurrencySelect,
  ItemsEditor,
  PayoutFields,
  coverInvalid,
  draftPayout,
  emptyItem,
  itemInvalid,
  itemsTotal,
  payoutBody,
  payoutErrors,
  type DraftItem,
} from '@/components/wish/editor';
import QrCode from '@/components/ui/QrCode';
import CopyButton from '@/components/ui/CopyButton';
import ShareRow from '@/components/ui/ShareRow';
import Spinner from '@/components/ui/Spinner';

type FieldName = 'title' | 'creatorName' | 'goal' | 'iconUrl' | 'items' | 'payout';

/** Шаблоны: тексты — в словаре (create.tpl), здесь — обложка. */
const TEMPLATES = [
  { key: 'birthday', cover: '/covers/birthday.jpg' },
  { key: 'wedding', cover: '/covers/flowers.jpg' },
  { key: 'housewarming', cover: '/covers/gift.jpg' },
  { key: 'dream', cover: '/covers/travel.jpg' },
] as const;
type TemplateKey = (typeof TEMPLATES)[number]['key'];

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Черновик формы в браузере: форму можно заполнить до входа, а почту спросить в конце.
 * pending — человек уже нажал «Создать», после входа вишлист создаётся сам.
 */
const DRAFT_KEY = 'solwish_create_draft';
interface Draft {
  title: string;
  creatorName: string;
  currency: Currency;
  mode: 'one' | 'many';
  goal: string;
  items: DraftItem[];
  eventDate: string;
  description: string;
  cover: string;
  payout: DraftPayout;
  template: TemplateKey | null;
  pending?: boolean;
}

function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    return d && Array.isArray(d.items) && d.payout ? d : null;
  } catch {
    return null;
  }
}
function saveDraft(d: Draft | null) {
  try {
    if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // приватный режим — без черновика
  }
}

function CreateForm() {
  const { t } = useLanguage();
  const c = t.create;
  const toast = useToast();
  const clearToasts = useClearToasts();
  const { ready: authReady, userId, authFetch } = useAuth();

  const [title, setTitle] = useState('');
  const [creatorName, setCreatorName] = useState('');
  const [currency, setCurrency] = useState<Currency>(DEFAULT_CURRENCY);
  const [mode, setMode] = useState<'one' | 'many'>('many');
  const [goal, setGoal] = useState('');
  const [items, setItems] = useState<DraftItem[]>([emptyItem(), emptyItem()]);
  const [eventDate, setEventDate] = useState('');
  const [description, setDescription] = useState('');
  const [cover, setCover] = useState<string>(DEFAULT_COVER);
  const [payout, setPayout] = useState(draftPayout());
  const [template, setTemplate] = useState<TemplateKey | null>(null);

  const [errors, setErrors] = useState<Set<FieldName>>(new Set());
  const [loading, setLoading] = useState(false);
  const [created, setCreated] = useState<Wish | null>(null);
  const [extraOpen, setExtraOpen] = useState(false);
  const [moreShare, setMoreShare] = useState(false);
  /** Нажали «Создать» без входа: показываем шаг с почтой, после входа создаём сами. */
  const [pending, setPending] = useState(false);
  const [restored, setRestored] = useState(false);
  const loginRef = useRef<HTMLDivElement>(null);

  // Черновик из браузера (после гидрации).
  useEffect(() => {
    const id = window.setTimeout(() => {
      const d = loadDraft();
      if (d) {
        setTitle(d.title);
        setCreatorName(d.creatorName);
        setCurrency(d.currency);
        setMode(d.mode);
        setGoal(d.goal);
        setItems(d.items.length ? d.items : [emptyItem(), emptyItem()]);
        setEventDate(d.eventDate);
        setDescription(d.description);
        setCover(d.cover || DEFAULT_COVER);
        setPayout({ ...draftPayout(), ...d.payout, banks: Array.isArray(d.payout.banks) ? d.payout.banks : [] });
        setTemplate(d.template);
        setPending(Boolean(d.pending));
        if (d.eventDate || (d.description && !d.template)) setExtraOpen(true);
      }
      setRestored(true);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const draft = useMemo<Draft>(
    () => ({ title, creatorName, currency, mode, goal, items, eventDate, description, cover, payout, template, pending }),
    [title, creatorName, currency, mode, goal, items, eventDate, description, cover, payout, template, pending]
  );
  useEffect(() => {
    if (restored && !created) saveDraft(draft);
  }, [draft, restored, created]);

  const filledItems = items.filter((i) => i.title.trim() || i.goal || i.url.trim());
  const total = mode === 'many' ? itemsTotal(filledItems) : Number(goal) > 0 ? Number(goal) : 0;
  const link = useMemo(() => (created && typeof window !== 'undefined' ? `${window.location.origin}/w/${created.id}` : ''), [created]);

  const applyTemplate = (key: TemplateKey) => {
    const tpl = c.tpl[key];
    setTemplate(key);
    setTitle(tpl.title);
    setDescription(tpl.desc);
    setCover(TEMPLATES.find((x) => x.key === key)!.cover);
    if (tpl.items.length) {
      setMode('many');
      setItems(tpl.items.map((title) => ({ ...emptyItem(), title })));
    }
    setErrors(new Set());
  };

  const validate = (): Set<FieldName> => {
    const bad = new Set<FieldName>();
    if (title.trim().length < 2) bad.add('title');
    if (!creatorName.trim()) bad.add('creatorName');
    const { min, max } = goalLimits();
    if (mode === 'many' && (!filledItems.length || filledItems.some(itemInvalid))) bad.add('items');
    if (!(total >= min && total <= max)) bad.add(mode === 'many' ? 'items' : 'goal');
    if (coverInvalid(cover)) bad.add('iconUrl');
    if (payoutErrors(payout).size) bad.add('payout');
    return bad;
  };

  const check = (): boolean => {
    const bad = validate();
    setErrors(bad);
    if (bad.size) toast(bad.has('payout') && bad.size === 1 ? c.errPayout : c.errRequired);
    return bad.size === 0;
  };

  const create = useCallback(async () => {
    setLoading(true);
    try {
      const { wish } = await fetchJson<{ wish: Wish }>(
        '/api/wishes',
        {
          method: 'POST',
          ...jsonBody({
            title: title.trim(),
            creatorName: creatorName.trim(),
            currency,
            goal: mode === 'one' ? Number(goal) : undefined,
            items:
              mode === 'many'
                ? filledItems.map((i) => ({ title: i.title.trim(), goal: Number(i.goal), url: i.url.trim() }))
                : undefined,
            description: description.trim(),
            eventDate: eventDate || null,
            iconUrl: cover,
            payout: payoutBody(payout),
          }),
        },
        authFetch
      );
      saveDraft(null);
      clearToasts();
      setPending(false);
      setCreated(wish);
      celebrate();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setPending(false);
      const fields = err instanceof ApiError ? err.fields : [];
      if (fields.some((f) => f.startsWith('payout'))) setErrors(new Set(['payout']));
      toast(humanizeError(err, t));
    } finally {
      setLoading(false);
    }
  }, [title, creatorName, currency, mode, goal, filledItems, description, eventDate, cover, payout, authFetch, clearToasts, toast, t]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!check()) return;
    if (!userId) {
      // Последний шаг — почта. Черновик уже сохранён, вишлист создастся сразу после входа.
      setPending(true);
      window.requestAnimationFrame(() => loginRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }
    create();
  };

  // Вошли (кодом или по ссылке из письма) после нажатия «Создать» — создаём без лишнего клика.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!restored || !authReady || !userId || !pending || loading || created || autoStarted.current) return;
    autoStarted.current = true;
    const id = window.setTimeout(() => {
      if (validate().size === 0) create();
      else setPending(false);
    }, 0);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, authReady, userId, pending, loading, created]);

  const shareNative = async () => {
    const text = fmt(c.shareText, { title: created?.title ?? '' });
    if (navigator.share) {
      try {
        await navigator.share({ title: 'SolWish', text, url: link });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    setMoreShare(true);
  };

  const reset = () => {
    setCreated(null);
    setTitle('');
    setCreatorName('');
    setGoal('');
    setItems([emptyItem(), emptyItem()]);
    setEventDate('');
    setDescription('');
    setCover(DEFAULT_COVER);
    setTemplate(null);
    setErrors(new Set());
    setExtraOpen(false);
    setMoreShare(false);
    autoStarted.current = false;
  };

  const err = (f: FieldName) => (errors.has(f) ? 'input-error' : '');

  // ---------- Готово ----------
  if (created) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="card animate-fade-up p-6 text-center sm:p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-mint-soft text-mint">
            <CircleCheck className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">{c.readyTitle}</h1>
          <p className="mx-auto mt-2 max-w-sm text-ink-2">{c.readyDesc}</p>

          <button type="button" onClick={shareNative} className="btn-primary mt-6 w-full py-3.5 text-base">
            <Share2 className="h-5 w-5" />
            {c.shareFriends}
          </button>

          <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-canvas p-1.5 pl-3">
            <span className="flex-1 truncate text-left font-mono text-sm text-ink-2">{link}</span>
            <CopyButton value={link} className="btn-secondary px-3 py-2 text-sm" />
          </div>

          <div className="mt-4">
            <button
              type="button"
              aria-expanded={moreShare}
              onClick={() => setMoreShare((v) => !v)}
              className="inline-flex items-center gap-1 text-sm font-semibold text-ink-2 hover:text-ink"
            >
              <ChevronDown className={`h-4 w-4 transition ${moreShare ? 'rotate-180' : ''}`} />
              {c.moreWays}
            </button>
            {moreShare && (
              <div className="mt-4 space-y-4">
                <ShareRow url={link} text={fmt(c.shareText, { title: created.title })} />
                <div className="flex justify-center">
                  <QrCode value={link} size={180} label={c.qrHint} />
                </div>
                <p className="text-xs text-ink-3">{c.qrHint}</p>
                <a
                  href={`/w/${created.id}/poster?download=1`}
                  download
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-strong"
                >
                  <Download className="h-4 w-4" />
                  {c.poster}
                </a>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-2 border-t border-line pt-5 sm:flex-row">
            <Link href={`/w/${created.id}`} className="btn-secondary flex-1">
              {c.open}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href={`/w/${created.id}/manage`} className="btn-ghost flex-1">
              <Settings2 className="h-4 w-4" />
              {c.manage}
            </Link>
          </div>
          <button type="button" onClick={reset} className="mt-2 text-sm font-semibold text-ink-3 hover:text-ink">
            {c.createAnother}
          </button>
        </div>
      </div>
    );
  }

  // ---------- Форма ----------
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[1fr_400px]">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">{c.title}</h1>
        <p className="mt-2 max-w-lg text-ink-2">{c.subtitle}</p>

        <div className="mt-6">
          <p className="mb-2 text-sm font-semibold text-ink-2">{c.tplTitle}</p>
          <div className="flex flex-wrap gap-2">
            {TEMPLATES.map(({ key }) => (
              <button
                key={key}
                type="button"
                aria-pressed={template === key}
                onClick={() => applyTemplate(key)}
                className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
                  template === key
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink'
                }`}
              >
                {c.tpl[key].label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={submit} noValidate className="card mt-5 space-y-6 p-5 sm:p-7">
          <div>
            <label htmlFor="title" className="field-label">
              {c.fTitle}
              <span className="text-xs font-medium text-ink-3">
                {title.length}/{LIMITS.titleMax}
              </span>
            </label>
            <input
              id="title"
              className={`input ${err('title')}`}
              value={title}
              maxLength={LIMITS.titleMax}
              placeholder={c.fTitlePh}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="creatorName" className="field-label">
              {c.fFor}
            </label>
            <input
              id="creatorName"
              className={`input ${err('creatorName')}`}
              value={creatorName}
              maxLength={LIMITS.nameMax}
              placeholder={c.fForPh}
              onChange={(e) => setCreatorName(e.target.value)}
            />
          </div>

          {/* Что дарить: список подарков или одна цель, в выбранной валюте */}
          <fieldset className="space-y-3">
            <legend className="field-label">{c.fGoal}</legend>
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" className="flex rounded-xl bg-canvas p-0.5">
                {(['many', 'one'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={mode === m}
                    onClick={() => setMode(m)}
                    className={`rounded-[10px] px-3 py-1.5 text-xs font-semibold transition ${mode === m ? 'bg-surface text-ink shadow-sm' : 'text-ink-2'}`}
                  >
                    {m === 'one' ? c.modeOne : c.modeMany}
                  </button>
                ))}
              </div>
              <CurrencySelect value={currency} onChange={setCurrency} />
            </div>

            {mode === 'one' ? (
              <div className="relative">
                <input
                  id="goal"
                  aria-label={c.fGoal}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={goalLimits().min}
                  className={`input pr-12 font-mono ${err('goal')}`}
                  value={goal}
                  placeholder={currency === 'KZT' ? '150000' : currency === 'RUB' ? '30000' : '300'}
                  onChange={(e) => setGoal(e.target.value)}
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">
                  {CURRENCY_SYMBOL[currency]}
                </span>
              </div>
            ) : (
              <ItemsEditor items={items} setItems={setItems} currency={currency} showErrors={errors.has('items')} />
            )}
            <p className="text-xs text-ink-3">{c.fGoalHint}</p>
          </fieldset>

          <div className="rounded-2xl bg-canvas p-4 sm:p-5">
            <PayoutFields value={payout} onChange={setPayout} showErrors={errors.has('payout')} />
          </div>

          {/* Необязательное — свернуто, чтобы форма была короче */}
          <div className="rounded-2xl border border-line">
            <button
              type="button"
              aria-expanded={extraOpen}
              onClick={() => setExtraOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
            >
              <span>
                <span className="block text-sm font-bold">{c.extraTitle}</span>
                <span className="block text-xs text-ink-3">{c.extraHint}</span>
              </span>
              <ChevronDown className={`h-5 w-5 shrink-0 text-ink-3 transition ${extraOpen ? 'rotate-180' : ''}`} />
            </button>
            {extraOpen && (
              <div className="space-y-6 border-t border-line p-4">
                <div>
                  <label htmlFor="eventDate" className="field-label">
                    {c.fEventDate}
                  </label>
                  <input id="eventDate" type="date" min={today()} className="input" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
                  <p className="mt-1 text-xs text-ink-3">{c.fEventDateHint}</p>
                </div>
              <div>
                <label htmlFor="story" className="field-label">
                  <span>
                    {c.fStory} <span className="font-normal text-ink-3">· {t.common.optional}</span>
                  </span>
                  <span className="text-xs font-medium text-ink-3">
                    {description.length}/{LIMITS.descriptionMax}
                  </span>
                </label>
                <textarea
                  id="story"
                  rows={3}
                  className="input resize-none"
                  value={description}
                  maxLength={LIMITS.descriptionMax}
                  placeholder={c.fStoryPh}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <CoverPicker value={cover} onChange={setCover} showError={errors.has('iconUrl')} />
              </div>
            )}
          </div>

          {!(pending && !userId && authReady) && (
            <button type="submit" disabled={loading} className="btn-primary w-full py-3.5 text-base">
              {loading ? <Spinner /> : <Gift className="h-5 w-5" />}
              {loading ? c.submitting : c.submit}
            </button>
          )}
        </form>

        {/* Отдельно от формы вишлиста: вложенные формы в HTML не работают. */}
        {pending && !userId && authReady && (
          <div ref={loginRef} className="card mt-4 border-2 border-brand/30 p-5 sm:p-7">
            <p className="flex items-center gap-2 text-base font-bold">
              <Mail className="h-5 w-5 text-brand" />
              {c.loginTitle}
            </p>
            <p className="mb-4 mt-1 text-sm text-ink-2">{c.loginDesc}</p>
            <LoginForm />
          </div>
        )}
      </div>

      {/* Живое превью */}
      {/* Предпросмотр рядом с формой; на телефоне он оказался бы под кнопкой «Создать» — там он не нужен. */}
      <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
        <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-ink-3">{c.preview}</p>
        <WishSummary
          title={title.trim() || c.previewTitle}
          description={description.trim()}
          creatorName={creatorName.trim()}
          iconUrl={cover}
          currency={currency}
          goal={total > 0 ? total : 100_000}
          raised={0}
          count={0}
          eventDate={eventDate || null}
        >
          {mode === 'many' && filledItems.some((i) => i.title.trim()) && (
            <ul className="space-y-1.5 border-t border-line pt-4 text-sm">
              {filledItems
                .filter((i) => i.title.trim())
                .map((i) => (
                  <li key={i.key} className="flex justify-between gap-3">
                    <span className="truncate font-semibold">{i.title}</span>
                    {Number(i.goal) > 0 && (
                      <span className="shrink-0 font-mono text-ink-2">
                        {Number(i.goal).toLocaleString('ru-RU')} {CURRENCY_SYMBOL[currency]}
                      </span>
                    )}
                  </li>
                ))}
            </ul>
          )}
        </WishSummary>
      </aside>
    </div>
  );
}

export default function CreateWishPage() {
  return <CreateForm />;
}
