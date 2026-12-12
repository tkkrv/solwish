'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, BookmarkCheck, Check, Clock, Download, EyeOff, FileText, Lock, LockOpen, RotateCcw, Save, Trash2, Users, X } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { fmt } from '@/i18n';
import { LIMITS, POLICY } from '@/lib/config';
import { countSenders } from '@/lib/senders';
import { CURRENCY_SYMBOL, formatMoney } from '@/lib/money';
import { goalLimits, type UpdateWishInput } from '@/lib/validation';
import { dateLocale } from '@/lib/client/format';
import { fetchJson, humanizeError, jsonBody } from '@/lib/client/errors';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/components/auth/AuthProvider';
import AuthGate from '@/components/auth/AuthGate';
import Spinner from '@/components/ui/Spinner';
import NotFoundCard from '@/components/NotFoundCard';
import {
  CoverPicker,
  ItemsEditor,
  PayoutFields,
  coverInvalid,
  draftPayout,
  itemInvalid,
  itemsTotal,
  payoutBody,
  payoutErrors,
  type DraftItem,
} from '@/components/wish/editor';
import type { Contribution, ContributionStatus, Reservation, Wish } from '@/lib/types';

type Tab = 'gifts' | 'edit';

/** Отметки «Я перевёл»: подтвердить, отклонить, вернуть в ожидание. */
function GiftsTab({ wish }: { wish: Wish }) {
  const { t, locale } = useLanguage();
  const mg = t.manage;
  const toast = useToast();
  const { authFetch } = useAuth();
  const loc = dateLocale(locale);
  const [list, setList] = useState<Contribution[] | null>(null);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetchJson<{ contributions: Contribution[] }>(`/api/wishes/${wish.id}/contributions`, { cache: 'no-store' }, authFetch),
      fetchJson<{ reservations: Reservation[] }>(`/api/wishes/${wish.id}/gifts`, { cache: 'no-store' }),
    ])
      .then(([c, g]) => {
        if (!alive) return;
        setList(c.contributions);
        setReservations(g.reservations);
      })
      .catch((err) => {
        if (!alive) return;
        setList([]);
        toast(humanizeError(err, t));
      });
    return () => {
      alive = false;
    };
  }, [wish.id, authFetch, tick, toast, t]);

  const decide = async (c: Contribution, status: ContributionStatus) => {
    setBusy(c.id);
    try {
      const { contribution } = await fetchJson<{ contribution: Contribution }>(
        `/api/wishes/${wish.id}/contributions/${c.id}`,
        { method: 'PATCH', ...jsonBody({ status }) },
        authFetch
      );
      setList((l) => l && l.map((x) => (x.id === c.id ? contribution : x)));
    } catch (err) {
      toast(humanizeError(err, t));
    } finally {
      setBusy(null);
    }
  };

  const clearReservation = async (itemId: string) => {
    setBusy(itemId);
    try {
      await fetchJson(`/api/wishes/${wish.id}/reservations?item=${itemId}`, { method: 'DELETE' }, authFetch);
      setReservations((r) => r.filter((x) => x.itemId !== itemId));
    } catch (err) {
      toast(humanizeError(err, t));
    } finally {
      setBusy(null);
    }
  };

  if (!list) {
    return (
      <div className="flex items-center gap-2 py-10 text-ink-3">
        <Spinner /> {t.common.loading}
      </div>
    );
  }

  const groups: { status: ContributionStatus; title: string }[] = [
    { status: 'pending', title: mg.pendingTitle },
    { status: 'confirmed', title: mg.confirmedTitle },
    { status: 'rejected', title: mg.rejectedTitle },
  ];

  const row = (c: Contribution) => {
    const item = c.itemId ? wish.items.find((i) => i.id === c.itemId) : null;
    return (
      <li key={c.id} className="card p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold">
              {c.from || t.wish.anonymous}
              {c.anonymous && (
                <span className="ml-2 inline-flex items-center gap-1 text-xs font-medium text-ink-3">
                  <EyeOff className="h-3.5 w-3.5" />
                  {mg.anonymousNote}
                </span>
              )}
            </p>
            <p className="text-xs text-ink-3">
              {new Date(c.createdAt).toLocaleString(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              {item ? ` · ${fmt(mg.forItem, { title: item.title })}` : ''}
            </p>
            {c.groupSize ? (
              <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-brand">
                <Users className="h-3.5 w-3.5" />
                {fmt(mg.groupLabel, { n: c.groupSize })}
              </p>
            ) : null}
          </div>
          <span className="shrink-0 font-mono text-lg font-bold">{formatMoney(c.amount, c.currency, loc)}</span>
        </div>
        {c.msg && <p className="mt-2 whitespace-pre-line break-words text-sm text-ink-2">“{c.msg}”</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {c.status === 'pending' ? (
            <>
              <button type="button" disabled={busy === c.id} onClick={() => decide(c, 'confirmed')} className="btn-primary px-3 py-2 text-sm">
                {busy === c.id ? <Spinner /> : <Check className="h-4 w-4" />}
                {mg.confirm}
              </button>
              <button type="button" disabled={busy === c.id} onClick={() => decide(c, 'rejected')} className="btn-ghost px-3 py-2 text-sm">
                <X className="h-4 w-4" />
                {mg.reject}
              </button>
            </>
          ) : (
            <button type="button" disabled={busy === c.id} onClick={() => decide(c, 'pending')} className="btn-ghost px-3 py-1.5 text-xs">
              {busy === c.id ? <Spinner /> : <RotateCcw className="h-3.5 w-3.5" />}
              {mg.undo}
            </button>
          )}
        </div>
      </li>
    );
  };

  const senders = countSenders(list);
  const confirmed = list.filter((c) => c.status === 'confirmed');

  const downloadCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      [t.report.colDate, t.report.colFrom, t.report.colItem, t.report.colAmount, 'Currency', t.report.colMessage],
      ...confirmed.map((c) => [
        new Date(c.createdAt).toISOString().slice(0, 10),
        c.groupSize ? `${c.from} (${fmt(mg.groupLabel, { n: c.groupSize })})` : c.from,
        (c.itemId && wish.items.find((i) => i.id === c.itemId)?.title) || '',
        c.amount,
        c.currency,
        c.msg,
      ]),
    ];
    const csv = '\uFEFF' + rows.map((r) => r.map(esc).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `solwish-${wish.id}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {senders >= POLICY.sendersWarn && (
        <div className="flex gap-3 rounded-2xl border border-warn/30 bg-warn-soft p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warn" />
          <div>
            <p className="font-bold text-ink">{fmt(mg.sendersWarnTitle, { n: senders })}</p>
            <p className="mt-1 text-ink-2">{mg.sendersWarnText}</p>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Link href={`/w/${wish.id}/report`} className="btn-secondary px-3 py-2 text-sm">
          <FileText className="h-4 w-4" />
          {mg.exportPdf}
        </Link>
        <button type="button" disabled={!confirmed.length} onClick={downloadCsv} className="btn-ghost px-3 py-2 text-sm">
          <Download className="h-4 w-4" />
          {mg.exportCsv}
        </button>
      </div>
      {groups.map(({ status, title }) => {
        const items = list.filter((c) => c.status === status);
        if (status === 'rejected' && !items.length) return null;
        return (
          <section key={status}>
            <h2 className="mb-1 flex items-center gap-2 text-lg font-extrabold">
              {status === 'pending' && <Clock className="h-5 w-5 text-brand" />}
              {title}
              {items.length > 0 && <span className="chip">{items.length}</span>}
            </h2>
            {status === 'pending' && <p className="mb-3 text-sm text-ink-3">{mg.pendingHint}</p>}
            {items.length ? (
              <ul className="mt-3 space-y-2">{items.map(row)}</ul>
            ) : (
              <div className="card mt-3 border-dashed p-6 text-center text-sm text-ink-2">
                {status === 'pending' ? mg.pendingEmpty : mg.noneYet}
              </div>
            )}
          </section>
        );
      })}

      {wish.items.length > 0 && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold">
            <BookmarkCheck className="h-5 w-5 text-mint" />
            {mg.reservationsTitle}
          </h2>
          {reservations.length ? (
            <ul className="card divide-y divide-line">
              {reservations.map((r) => (
                <li key={r.itemId} className="flex items-center justify-between gap-3 p-4 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{wish.items.find((i) => i.id === r.itemId)?.title ?? r.itemId}</span>
                    <span className="text-ink-3">{fmt(t.wish.reserved, { name: r.name })}</span>
                  </span>
                  <button type="button" disabled={busy === r.itemId} onClick={() => clearReservation(r.itemId)} className="btn-ghost shrink-0 px-3 py-1.5 text-xs">
                    {busy === r.itemId ? <Spinner /> : <X className="h-3.5 w-3.5" />}
                    {mg.clearReservation}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="card border-dashed p-6 text-center text-sm text-ink-2">{mg.reservationsEmpty}</div>
          )}
        </section>
      )}
      <button type="button" onClick={() => setTick((n) => n + 1)} className="text-sm font-semibold text-ink-3 hover:text-ink">
        <RotateCcw className="mr-1 inline h-3.5 w-3.5" />
        {t.common.refresh}
      </button>
    </div>
  );
}

/** Настройки: тексты, цель и желания, реквизиты, обложка, закрыть/удалить. */
function EditTab({ wish, onSaved }: { wish: Wish; onSaved: (w: Wish) => void }) {
  const { t } = useLanguage();
  const mg = t.manage;
  const toast = useToast();
  const router = useRouter();
  const { authFetch } = useAuth();
  const [form, setForm] = useState({
    title: wish.title,
    description: wish.description,
    creatorName: wish.creatorName,
    eventDate: wish.eventDate ?? '',
    iconUrl: wish.iconUrl,
  });
  const [goal, setGoal] = useState(String(wish.goal));
  const [items, setItems] = useState<DraftItem[]>(
    wish.items.map((i) => ({ key: i.id, id: i.id, title: i.title, goal: String(i.goal), url: i.url ?? '' }))
  );
  const [payout, setPayout] = useState(draftPayout(wish.payout));
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState<null | 'save' | 'close' | 'delete'>(null);

  const listMode = wish.items.length > 0;
  const total = listMode ? itemsTotal(items) : Number(goal) || 0;
  const { min, max } = goalLimits();
  const goalOk = total >= min && total <= max && (!listMode || (items.length > 0 && !items.some(itemInvalid)));
  const valid = form.title.trim().length >= 2 && form.creatorName.trim() && goalOk && !payoutErrors(payout).size && !coverInvalid(form.iconUrl);

  const call = async (kind: 'save' | 'close' | 'delete', patch?: UpdateWishInput | Record<string, unknown>) => {
    setBusy(kind);
    try {
      if (kind === 'delete') {
        await fetchJson(`/api/wishes/${wish.id}`, { method: 'DELETE' }, authFetch);
        toast(mg.deleted, 'success');
        router.push('/my');
        return;
      }
      const { wish: updated } = await fetchJson<{ wish: Wish }>(`/api/wishes/${wish.id}`, { method: 'PATCH', ...jsonBody(patch) }, authFetch);
      onSaved(updated);
      toast(mg.saved, 'success');
    } catch (err) {
      toast(humanizeError(err, t));
    } finally {
      setBusy(null);
    }
  };

  const save = () => {
    setShowErrors(true);
    if (!valid) {
      toast(t.create.errRequired);
      return;
    }
    call('save', {
      title: form.title.trim(),
      description: form.description.trim(),
      creatorName: form.creatorName.trim(),
      eventDate: form.eventDate || null,
      iconUrl: form.iconUrl,
      payout: payoutBody(payout),
      ...(listMode
        ? { items: items.map((i) => ({ id: i.id, title: i.title.trim(), goal: Number(i.goal), url: i.url.trim() })) }
        : { goal: Number(goal) }),
    });
  };

  return (
    <>
      <div className="card space-y-6 p-5 sm:p-7">
        <div>
          <label htmlFor="m-title" className="field-label">
            {t.create.fTitle}
          </label>
          <input
            id="m-title"
            className={`input ${showErrors && form.title.trim().length < 2 ? 'input-error' : ''}`}
            maxLength={LIMITS.titleMax}
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="m-for" className="field-label">
              {t.create.fFor}
            </label>
            <input
              id="m-for"
              className={`input ${showErrors && !form.creatorName.trim() ? 'input-error' : ''}`}
              maxLength={LIMITS.nameMax}
              value={form.creatorName}
              onChange={(e) => setForm((f) => ({ ...f, creatorName: e.target.value }))}
            />
          </div>
          <div>
            <label htmlFor="m-date" className="field-label">
              {t.create.fEventDate}
            </label>
            <input
              id="m-date"
              type="date"
              className="input"
              value={form.eventDate}
              onChange={(e) => setForm((f) => ({ ...f, eventDate: e.target.value }))}
            />
          </div>
        </div>
        <div>
          <label htmlFor="m-story" className="field-label">
            {t.create.fStory}
          </label>
          <textarea
            id="m-story"
            rows={3}
            className="input resize-none"
            maxLength={LIMITS.descriptionMax}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="field-label">
            {mg.goalTitle} <span className="font-normal text-ink-3">· {wish.currency}</span>
          </legend>
          {listMode ? (
            <ItemsEditor items={items} setItems={setItems} currency={wish.currency} showErrors={showErrors} />
          ) : (
            <div className="relative">
              <input
                aria-label={t.create.fGoal}
                type="number"
                inputMode="decimal"
                step="any"
                min={min}
                className={`input pr-12 font-mono ${goalOk ? '' : 'input-error'}`}
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-3">
                {CURRENCY_SYMBOL[wish.currency]}
              </span>
            </div>
          )}
          <p className="text-xs text-ink-3">{listMode ? mg.goalHint : t.create.fGoalHint}</p>
        </fieldset>

        <div className="rounded-2xl bg-canvas p-4 sm:p-5">
          <PayoutFields value={payout} onChange={setPayout} showErrors={showErrors} />
        </div>

        <CoverPicker value={form.iconUrl} onChange={(v) => setForm((f) => ({ ...f, iconUrl: v }))} showError={showErrors && coverInvalid(form.iconUrl)} />

        <button type="button" disabled={!!busy} onClick={save} className="btn-primary w-full">
          {busy === 'save' ? <Spinner /> : <Save className="h-4 w-4" />}
          {mg.save}
        </button>
      </div>

      <div className="card mt-6 divide-y divide-line">
        {wish.autoClosed ? (
          <p className="p-5 text-sm text-ink-2">{fmt(mg.autoClosed, { days: POLICY.autoCloseAfterEventDays })}</p>
        ) : (
          <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-ink-2">
              <p>{mg.closeHint}</p>
              <p className="mt-1 text-xs text-ink-3">
                {fmt(mg.autoCloseHint, { days: POLICY.autoCloseAfterEventDays, noDate: POLICY.autoCloseNoDateDays })}
              </p>
            </div>
            <button type="button" disabled={!!busy} onClick={() => call('close', { closed: !wish.closed })} className="btn-secondary shrink-0">
              {busy === 'close' ? <Spinner /> : wish.closed ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              {wish.closed ? mg.reopen : mg.close}
            </button>
          </div>
        )}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-2">{mg.deleteConfirm}</p>
          <button
            type="button"
            disabled={!!busy}
            onClick={() => window.confirm(mg.deleteConfirm) && call('delete')}
            className="btn shrink-0 border border-danger/30 bg-danger-soft text-danger hover:bg-danger/10"
          >
            {busy === 'delete' ? <Spinner /> : <Trash2 className="h-4 w-4" />}
            {mg.delete}
          </button>
        </div>
      </div>
    </>
  );
}

function Manage({ id }: { id: string }) {
  const { t } = useLanguage();
  const mg = t.manage;
  const { authFetch, userId } = useAuth();
  const [state, setState] = useState<{ wish: Wish; isOwner: boolean } | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('gifts');

  const load = useCallback(() => {
    fetchJson<{ wish: Wish; isOwner: boolean }>(`/api/wishes/${id}`, { cache: 'no-store' }, authFetch)
      .then(setState)
      .catch(() => setState(null));
  }, [id, authFetch]);

  useEffect(() => {
    let alive = true;
    fetchJson<{ wish: Wish; isOwner: boolean }>(`/api/wishes/${id}`, { cache: 'no-store' }, authFetch)
      .then((d) => alive && setState(d))
      .catch(() => alive && setState(null));
    return () => {
      alive = false;
    };
  }, [id, authFetch, userId]);

  if (state === undefined) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-ink-3">
        <Spinner /> {t.common.loading}
      </div>
    );
  }
  if (state === null) return <NotFoundCard kind="wish" />;
  const { wish, isOwner } = state;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <Link href={`/w/${wish.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft className="h-4 w-4" />
        {mg.back}
      </Link>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight">{mg.title}</h1>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <p className="text-ink-2">
          {wish.title}
          {wish.closed && <span className="chip ml-2 py-0.5 text-ink-3">{t.my.closedBadge}</span>}
        </p>
        <a href={`/w/${wish.id}/poster?download=1`} download className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-strong">
          <Download className="h-4 w-4" />
          {mg.poster}
        </a>
      </div>

      {!isOwner ? (
        <div className="card mt-8 p-6 text-center text-ink-2">{mg.notOwner}</div>
      ) : (
        <>
          <div role="tablist" className="mt-8 inline-flex rounded-xl bg-surface p-1 shadow-sm">
            {(['gifts', 'edit'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`rounded-[10px] px-4 py-2 text-sm font-semibold transition ${tab === k ? 'bg-ink text-white' : 'text-ink-2 hover:text-ink'}`}
              >
                {k === 'gifts' ? mg.tabGifts : mg.tabEdit}
              </button>
            ))}
          </div>
          <div className="mt-6">
            {tab === 'gifts' ? (
              <GiftsTab wish={wish} />
            ) : (
              <EditTab key={JSON.stringify(wish)} wish={wish} onSaved={(w) => (w ? setState({ wish: w, isOwner: true }) : load())} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function ManageWishPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t } = useLanguage();
  return (
    <AuthGate prompt={t.auth.gateManage}>
      <Manage id={id} />
    </AuthGate>
  );
}
