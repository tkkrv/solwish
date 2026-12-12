'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronDown, CircleCheck, CreditCard, Info, Lock, MessageSquareText, Phone, Send, Sparkles, UserRound, Users } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { fmt } from '@/i18n';
import { LIMITS } from '@/lib/config';
import { suggestedAmounts } from '@/lib/amounts';
import { formatMoney, CURRENCY_SYMBOL } from '@/lib/money';
import { dateLocale } from '@/lib/client/format';
import { checkText } from '@/lib/moderation';
import { fetchJson, humanizeError, jsonBody } from '@/lib/client/errors';
import { celebrate } from '@/lib/client/confetti';
import { useLocationHref } from '@/lib/client/hooks';
import { useToast } from '@/components/Toast';
import CopyButton from '@/components/ui/CopyButton';
import { bankLabel } from '@/lib/banks';
import Spinner from '@/components/ui/Spinner';
import type { Contribution, Wish } from '@/lib/types';

type Tone = 'warm' | 'funny' | 'formal' | 'short';
const TONES: Tone[] = ['warm', 'funny', 'formal', 'short'];
type Step = 'form' | 'done';

/** Строка реквизита с кнопкой «Копировать». */
function PayRow({
  icon: Icon,
  label,
  value,
  copy = true,
  extra,
}: {
  icon: typeof Phone;
  label: string;
  value: string;
  copy?: boolean;
  extra?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-canvas p-3">
      <Icon className="h-5 w-5 shrink-0 text-brand" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-ink-3">{label}</p>
        <p className="whitespace-pre-line break-words font-mono text-sm font-semibold sm:text-base">{value}</p>
        {extra}
      </div>
      {copy && <CopyButton value={value.replace(/\s/g, '')} className="btn-secondary shrink-0 px-3 py-1.5 text-xs" />}
    </div>
  );
}

/**
 * Подарок деньгами без эквайринга, один экран:
 * на что и сколько → реквизиты получателя (друг переводит сам) → имя и открытка → «Я перевёл(а)».
 * Получатель подтверждает поступление на странице управления или в Telegram.
 */
export default function ContributePanel({
  wish,
  remaining,
  perItem = {},
  itemId,
  onItemChange,
  onSent,
  demo = false,
}: {
  wish: Wish;
  remaining: number;
  /** Сколько уже подтверждено по каждому подарку — чтобы предложить «закрыть остаток». */
  perItem?: Record<string, number>;
  itemId: string;
  onItemChange: (id: string) => void;
  onSent: (c: Contribution) => void;
  /** Демо: всё как у настоящего друга, но запросы не отправляются. */
  demo?: boolean;
}) {
  const { t, locale } = useLanguage();
  const g = t.give;
  const toast = useToast();
  const loc = dateLocale(locale);
  const money = (v: number) => formatMoney(v, wish.currency, loc);
  const recipient = wish.creatorName || t.wish.anonymous;

  const item = wish.items.find((i) => i.id === itemId);
  const base = item ? item.goal : wish.goal;
  const itemLeft = item ? Math.max(item.goal - (perItem[item.id] ?? 0), 0) : 0;
  const presets = suggestedAmounts(base, item ? itemLeft || base : remaining);

  const [step, setStep] = useState<Step>('form');
  const [amount, setAmount] = useState<number | null>(null);
  const [custom, setCustom] = useState('');
  const [name, setName] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [group, setGroup] = useState(false);
  const [groupSize, setGroupSize] = useState('');
  const href = useLocationHref();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  // Выбрали подарок в списке («Переведу деньги») — сразу подставляем его оставшуюся стоимость.
  const [shownItem, setShownItem] = useState(itemId);
  if (shownItem !== itemId) {
    setShownItem(itemId);
    const left = Math.round(itemLeft || base);
    if (item && left >= LIMITS.minGift && left <= LIMITS.maxGift) {
      setAmount(left);
      setCustom('');
    }
  }
  const [sent, setSent] = useState<Contribution | null>(null);

  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState<Tone | null>(null);
  const [aiOptions, setAiOptions] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    fetch('/api/ai/status')
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((d) => alive && setAiEnabled(Boolean(d.enabled)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const value = custom ? Number(custom.replace(',', '.')) : (amount ?? 0);
  const amountValid = Number.isFinite(value) && value >= LIMITS.minGift && value <= LIMITS.maxGift;
  const textCheck = checkText(`${name} ${message}`);
  const groupNum = Number(groupSize);
  const groupValid = !group || (Number.isInteger(groupNum) && groupNum >= 2 && groupNum <= LIMITS.groupMax);
  const canNext = amountValid && textCheck.ok && groupValid && !wish.closed;
  const transferNote = fmt(g.transferNoteText, { title: wish.title }).slice(0, 60);
  const pageUrl = href ? href.split('#')[0].split('?')[0] : '';
  const groupChat = fmt(g.groupChatText, { name: recipient, title: wish.title, url: pageUrl });
  const messageLeft = LIMITS.messageMax - message.length;

  const suggest = async (tone: Tone) => {
    setAiBusy(tone);
    try {
      const { options } = await fetchJson<{ options: string[] }>(
        '/api/ai/greeting',
        {
          method: 'POST',
          ...jsonBody(
            demo
              ? { occasion: wish.title, recipient: wish.creatorName, lang: locale, tone, draft: message.trim() }
              : { wishId: wish.id, lang: locale, tone, draft: message.trim() }
          ),
        }
      );
      setAiOptions(options);
    } catch (err) {
      toast(/rate_limited/.test((err as Error)?.message || '') ? t.errors.rateLimited : g.aiError);
    } finally {
      setAiBusy(null);
    }
  };

  const confirmSent = async () => {
    if (!canNext) return;
    setBusy(true);
    try {
      // Если AI включён — проверка смысла текста (грубые слова словарь уже поймал).
      if (aiEnabled && message.trim() && !demo) {
        const mod = await fetchJson<{ ok: boolean }>('/api/ai/moderate', { method: 'POST', ...jsonBody({ texts: [name, message] }) }).catch(
          () => ({ ok: true })
        );
        if (!mod.ok) {
          toast(g.modAi);
          return;
        }
      }
      let contribution: Contribution;
      if (demo) {
        await new Promise((r) => setTimeout(r, 700));
        contribution = {
          id: `demo-${Date.now()}`,
          wishId: wish.id,
          itemId: itemId || null,
          amount: value,
          currency: wish.currency,
          from: anonymous ? '' : name.trim(),
          msg: message.trim(),
          anonymous,
          groupSize: group ? groupNum : null,
          status: 'confirmed',
          createdAt: new Date().toISOString(),
        };
      } else {
        ({ contribution } = await fetchJson<{ contribution: Contribution }>(`/api/wishes/${wish.id}/contributions`, {
          method: 'POST',
          ...jsonBody({
            amount: value,
            itemId: itemId || null,
            from: name.trim(),
            message: message.trim(),
            anonymous,
            groupSize: group ? groupNum : null,
          }),
        }));
      }
      setSent(contribution);
      setStep('done');
      celebrate();
      onSent(contribution);
    } catch (err) {
      toast(humanizeError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setStep('form');
    setAmount(null);
    setCustom('');
    setMessage('');
    setGroup(false);
    setGroupSize('');
    setMoreOpen(false);
    setSent(null);
    setAiOptions([]);
  };

  if (wish.closed) {
    return (
      <div id="gift" className="card scroll-mt-24 p-6 text-center">
        <Lock className="mx-auto h-8 w-8 text-ink-3" />
        <p className="mt-3 font-bold">{t.wish.closedTitle}</p>
        <p className="mt-1 text-sm text-ink-2">{t.wish.closedDesc}</p>
      </div>
    );
  }

  // ---------- 3. Готово ----------
  if (step === 'done' && sent) {
    return (
      <div id="gift" className="card scroll-mt-24 animate-fade-up p-6 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-mint-soft text-mint">
          <CircleCheck className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-extrabold">{g.doneTitle}</h2>
        <p className="mx-auto mt-2 max-w-xs text-ink-2">{fmt(g.doneDesc, { name: recipient })}</p>
        {demo && <p className="mt-3 rounded-xl bg-brand-soft px-3 py-2 text-xs font-semibold text-brand">{g.demoNote}</p>}
        <div className="mt-6 flex flex-col gap-2">
          {!demo && (
            <Link href={`/card/${sent.id}`} className="btn-primary">
              {g.viewCard}
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
          <button type="button" onClick={reset} className="btn-ghost">
            {g.sendAnother}
          </button>
        </div>
      </div>
    );
  }

  // ---------- 1. Сумма и открытка ----------
  const p = wish.payout;
  return (
    <div id="gift" className="card scroll-mt-24 p-5 sm:p-6">
      <h2 className="text-xl font-extrabold">{g.title}</h2>
      <p className="mt-1.5 text-sm text-ink-2">{fmt(g.step2Desc, { name: recipient })}</p>

      {wish.items.length > 0 && (
        <div className="mt-4">
          <label htmlFor="gift-item" className="field-label">
            {g.forItem}
          </label>
          <select id="gift-item" className="input" value={itemId} onChange={(e) => onItemChange(e.target.value)}>
            <option value="">{g.anyItem}</option>
            {wish.items
              .filter((i) => i.id === itemId || !(i.goal > 0 && (perItem[i.id] ?? 0) >= i.goal))
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title} · {money(i.goal)}
                </option>
              ))}
          </select>
        </div>
      )}

      <fieldset className="mt-4">
        <legend className="field-label">{g.amount}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
          {presets.map((v) => {
            const active = !custom && amount === v;
            return (
              <button
                key={v}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setAmount(v);
                  setCustom('');
                }}
                className={`rounded-xl border px-2 py-2.5 font-mono text-sm font-semibold transition ${
                  active ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-surface hover:border-line-strong'
                }`}
              >
                {money(v)}
              </button>
            );
          })}
        </div>
        <div className="relative mt-2">
          <input
            aria-label={g.custom}
            type="number"
            inputMode="decimal"
            min={LIMITS.minGift}
            step="any"
            className={`input pr-10 font-mono ${custom && !amountValid ? 'input-error' : ''}`}
            value={custom}
            placeholder={g.custom}
            onChange={(e) => setCustom(e.target.value)}
          />
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">
            {CURRENCY_SYMBOL[wish.currency]}
          </span>
        </div>
      </fieldset>

      <div className="mt-4">
        <div className="field-label">
          <span>{amountValid ? fmt(g.step2Title, { amount: money(value) }) : g.howTo}</span>
          {amountValid && <CopyButton value={String(value)} label={g.copyAmount} className="btn-ghost px-2 py-1 text-xs" />}
        </div>
        <div className="space-y-2">
          {p.kaspi && (
            <PayRow
              icon={Phone}
              label={g.kaspi}
              value={p.kaspi}
              extra={
                p.banks?.length ? (
                  <span className="mt-1 flex flex-wrap gap-1">
                    {p.banks.map((b) => (
                      <span key={b} className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand">
                        {bankLabel(b)}
                      </span>
                    ))}
                  </span>
                ) : null
              }
            />
          )}
          {p.card && <PayRow icon={CreditCard} label={g.card} value={p.card} />}
          {p.holder && <PayRow icon={UserRound} label={g.holder} value={p.holder} copy={false} />}
          {p.note && <PayRow icon={Info} label={g.note} value={p.note} copy={false} />}
          <PayRow icon={MessageSquareText} label={g.transferNote} value={transferNote} />
        </div>
        <p className="mt-1.5 text-xs text-ink-3">{g.transferNoteHint}</p>
      </div>

      <div className="mt-4">
        <label htmlFor="gift-name" className="field-label">
          {g.yourName}
        </label>
        <input
          id="gift-name"
          className="input"
          maxLength={LIMITS.nameMax}
          value={name}
          placeholder={group ? g.groupNamePh : g.yourNamePh}
          onChange={(e) => setName(e.target.value)}
        />
        {moreOpen || group || anonymous ? (
          <div className="mt-1">
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-ink-2">
            <input
              type="checkbox"
              checked={group}
              onChange={(e) => setGroup(e.target.checked)}
              className="h-4 w-4 rounded border-line-strong accent-brand"
            />
            <Users className="h-4 w-4 text-ink-3" />
            {g.groupToggle}
          </label>
          {group && (
            <div className="mt-2 space-y-2 rounded-xl border border-line bg-canvas p-3">
              <p className="text-xs text-ink-2">{fmt(g.groupHint, { name: recipient })}</p>
              <div className="flex items-center gap-2">
                <label htmlFor="gift-group" className="text-sm font-semibold">
                  {g.groupSize}
                </label>
                <input
                  id="gift-group"
                  type="number"
                  inputMode="numeric"
                  min={2}
                  max={LIMITS.groupMax}
                  className={`input w-24 py-1.5 font-mono ${groupSize && !groupValid ? 'input-error' : ''}`}
                  value={groupSize}
                  onChange={(e) => setGroupSize(e.target.value)}
                />
              </div>
              <div>
                <p className="mb-1 text-xs font-semibold text-ink-3">{g.groupChatTitle}</p>
                <div className="rounded-lg bg-surface p-2.5 text-xs text-ink-2">
                  <p className="whitespace-pre-line break-words">{groupChat}</p>
                  <CopyButton value={groupChat} className="btn-secondary mt-2 px-2.5 py-1 text-xs" />
                </div>
              </div>
            </div>
          )}
          <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-sm text-ink-2">
            <input
              type="checkbox"
              checked={anonymous}
              onChange={(e) => setAnonymous(e.target.checked)}
              className="h-4 w-4 rounded border-line-strong accent-brand"
            />
            {g.anonymousToggle}
          </label>
          {anonymous && <p className="mt-1 text-xs text-ink-3">{fmt(g.anonymousHint, { name: recipient })}</p>}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-ink-3 hover:text-ink"
          >
            <ChevronDown className="h-4 w-4" />
            {g.more}
          </button>
        )}
      </div>

      <div className="mt-4">
        <label htmlFor="gift-msg" className="field-label">
          {g.message}
          <span className={`text-xs font-medium ${messageLeft < 20 ? 'text-warn' : 'text-ink-3'}`}>
            {fmt(g.charsLeft, { n: messageLeft })}
          </span>
        </label>
        <textarea
          id="gift-msg"
          rows={3}
          maxLength={LIMITS.messageMax}
          className={`input resize-none ${!textCheck.ok ? 'input-error' : ''}`}
          value={message}
          placeholder={g.messagePh}
          onChange={(e) => setMessage(e.target.value)}
        />
        {!textCheck.ok && (
          <p role="alert" className="mt-1.5 text-xs font-semibold text-danger">
            {textCheck.reason === 'link' ? g.modLink : g.modProfanity}
          </p>
        )}
        {aiEnabled && (
          <div className="mt-2">
            <button
              type="button"
              aria-expanded={aiOpen}
              onClick={() => setAiOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-strong"
            >
              <Sparkles className="h-4 w-4" />
              {g.aiHelp}
            </button>
            {aiOpen && (
              <div className="mt-2 rounded-xl border border-line bg-canvas p-3">
                <div className="flex flex-wrap gap-1.5">
                  {TONES.map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      disabled={!!aiBusy}
                      onClick={() => suggest(tone)}
                      className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink-2 hover:border-brand hover:text-brand disabled:opacity-60"
                    >
                      {aiBusy === tone && <Spinner />}
                      {g.aiTones[tone]}
                    </button>
                  ))}
                </div>
                {aiBusy && <p className="mt-2 text-xs text-ink-3">{g.aiLoading}</p>}
                {aiOptions.length > 0 && (
                  <>
                    <ul className="mt-2 space-y-1.5">
                      {aiOptions.map((o) => (
                        <li key={o}>
                          <button
                            type="button"
                            onClick={() => {
                              setMessage(o.slice(0, LIMITS.messageMax));
                              setAiOpen(false);
                              setAiOptions([]);
                            }}
                            className="w-full break-words rounded-lg border border-line bg-surface px-3 py-2 text-left text-sm hover:border-brand"
                          >
                            {o}
                          </button>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1.5 text-xs text-ink-3">{g.aiPick}</p>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <button type="button" disabled={!canNext || busy} onClick={confirmSent} className="btn-primary mt-5 w-full py-3.5 text-base">
        {busy ? <Spinner /> : <Send className="h-5 w-5" />}
        {busy ? g.sending : amountValid ? `${g.sent} · ${money(value)}` : g.sent}
      </button>
      <p className="mt-2 text-center text-xs text-ink-3">{fmt(g.honest, { name: recipient })}</p>
      {demo && <p className="mt-3 rounded-xl bg-brand-soft px-3 py-2 text-center text-xs font-semibold text-brand">{g.demoNote}</p>}
    </div>
  );
}
