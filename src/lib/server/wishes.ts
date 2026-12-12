import 'server-only';
import { PHONE_BANK_IDS } from '@/lib/banks';
import { customAlphabet } from 'nanoid';
import { getSupabase } from './supabase';
import { DEFAULT_COVER } from '../covers';
import type { CreateWishInput, UpdateWishInput } from '../validation';
import { goalLimits, wishIdSchema } from '../validation';
import { isCurrency, DEFAULT_CURRENCY } from '../money';
import { POLICY } from '../config';
import type { OwnedWish, Payout, Wish, WishItem } from '../types';

interface WishRow {
  id: string;
  title: string;
  description: string | null;
  amount_sol?: number | string | null;
  icon_url: string | null;
  creator_name: string | null;
  created_at?: string | null;
  event_date?: string | null;
  goal_currency?: string | null;
  goal_fiat?: number | string | null;
  items?: unknown;
  closed?: boolean | null;
  owner_id?: string | null;
  payout?: unknown;
}

const newId = customAlphabet('0123456789abcdefghijkmnpqrstuvwxyz', 12);

function parseItems(raw: unknown): WishItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x) => x && typeof x === 'object')
    .map((x: { id?: unknown; title?: unknown; goal?: unknown; url?: unknown }) => ({
      id: String(x.id ?? ''),
      title: String(x.title ?? ''),
      goal: Number(x.goal ?? 0),
      ...(typeof x.url === 'string' && /^https?:\/\//.test(x.url) ? { url: x.url } : {}),
    }))
    .filter((x) => /^i\d{1,3}$/.test(x.id) && x.title && x.goal > 0);
}

function parsePayout(raw: unknown): Payout {
  if (!raw || typeof raw !== 'object') return {};
  const p = raw as Record<string, unknown>;
  const out: Payout = {};
  for (const k of ['kaspi', 'card', 'holder', 'note'] as const) {
    if (typeof p[k] === 'string' && p[k]) out[k] = p[k] as string;
  }
  if (Array.isArray(p.banks)) {
    const banks = p.banks.filter((b): b is string => typeof b === 'string' && (PHONE_BANK_IDS as string[]).includes(b));
    if (banks.length) out.banks = banks;
  }
  return out;
}

const DAY = 86_400_000;

/** Автозакрытие: через N дней после события, а без даты — через M дней после создания. */
export function isAutoClosed(eventDate: string | null, createdAt: string | null, now = Date.now()): boolean {
  if (eventDate) {
    const t = Date.parse(`${eventDate}T00:00:00Z`);
    return !Number.isNaN(t) && now > t + (POLICY.autoCloseAfterEventDays + 1) * DAY;
  }
  if (createdAt) {
    const t = Date.parse(createdAt);
    return !Number.isNaN(t) && now > t + POLICY.autoCloseNoDateDays * DAY;
  }
  return false;
}

function toWish(row: WishRow): OwnedWish {
  const autoClosed = isAutoClosed(row.event_date || null, row.created_at || null);
  const currency = isCurrency(row.goal_currency) ? row.goal_currency : DEFAULT_CURRENCY;
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    iconUrl: row.icon_url || DEFAULT_COVER,
    creatorName: row.creator_name || '',
    createdAt: row.created_at || null,
    eventDate: row.event_date || null,
    currency,
    goal: Number(row.goal_fiat ?? row.amount_sol ?? 0) || 0,
    items: parseItems(row.items),
    closed: Boolean(row.closed) || autoClosed,
    autoClosed,
    payout: parsePayout(row.payout),
    ownerId: row.owner_id ?? null,
  };
}

/** Публичная часть: без владельца. */
export function publicWish(w: OwnedWish): Wish {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { ownerId, ...rest } = w;
  return rest;
}

/** null = вишлиста нет (или id некорректный). Ошибки базы пробрасываются. */
export async function getWish(id: string): Promise<OwnedWish | null> {
  if (!wishIdSchema.safeParse(id).success) return null;
  const { data, error } = await getSupabase().from('wishes').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? toWish(data as WishRow) : null;
}

const round = (v: number) => Math.round(v * 100) / 100;

export async function createWish(input: CreateWishInput, ownerId: string): Promise<OwnedWish> {
  const items = (input.items || []).map((it, idx) => ({
    id: `i${idx + 1}`,
    title: it.title,
    goal: round(it.goal),
    ...(it.url ? { url: it.url } : {}),
  }));
  const goal = round(items.length ? items.reduce((s, i) => s + i.goal, 0) : input.goal!);
  const row: Record<string, unknown> = {
    id: `wish_${newId()}`,
    title: input.title,
    description: input.description || '',
    icon_url: input.iconUrl || DEFAULT_COVER,
    creator_name: input.creatorName,
    goal_currency: input.currency,
    goal_fiat: goal,
    owner_id: ownerId,
    payout: input.payout,
  };
  if (input.eventDate) row.event_date = input.eventDate;
  if (items.length) row.items = items;
  const { data, error } = await getSupabase().from('wishes').insert([row]).select().single();
  if (error) throw error;
  return toWish(data as WishRow);
}

export class GoalChangeError extends Error {}

/** Пересчёт цели при изменении списка желаний или суммы. id существующих пунктов сохраняются. */
function goalChange(wish: Wish, patch: UpdateWishInput): Record<string, unknown> | null {
  if (patch.items === undefined && patch.goal === undefined) return null;
  let items: WishItem[] = [];
  let total: number;
  if (patch.items?.length) {
    const known = new Set(wish.items.map((i) => i.id));
    const num = (id: string) => Number(id.slice(1));
    let next = Math.max(0, ...wish.items.map((i) => num(i.id)), ...patch.items.map((i) => (i.id ? num(i.id) : 0))) + 1;
    const used = new Set<string>();
    items = patch.items.map((it) => {
      let id = it.id && known.has(it.id) && !used.has(it.id) ? it.id : '';
      if (!id) id = `i${next++}`;
      used.add(id);
      return { id, title: it.title, goal: round(it.goal), ...(it.url ? { url: it.url } : {}) };
    });
    if (next > 999) throw new GoalChangeError('too_many_items');
    total = items.reduce((s, i) => s + i.goal, 0);
  } else if (patch.goal !== undefined) {
    total = patch.goal;
  } else {
    throw new GoalChangeError('invalid_goal');
  }
  const { min, max } = goalLimits();
  if (!(total >= min && total <= max)) throw new GoalChangeError('invalid_goal');
  return { items, goal_fiat: round(total) };
}

export async function updateWish(wish: Wish, patch: UpdateWishInput): Promise<OwnedWish | null> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString(), ...goalChange(wish, patch) };
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.description !== undefined) row.description = patch.description;
  if (patch.creatorName !== undefined) row.creator_name = patch.creatorName;
  if (patch.iconUrl !== undefined) row.icon_url = patch.iconUrl;
  if (patch.eventDate !== undefined) row.event_date = patch.eventDate;
  if (patch.closed !== undefined) row.closed = patch.closed;
  if (patch.payout !== undefined) row.payout = patch.payout;
  const { data, error } = await getSupabase().from('wishes').update(row).eq('id', wish.id).select().maybeSingle();
  if (error) throw error;
  return data ? toWish(data as WishRow) : null;
}

export async function deleteWish(id: string): Promise<void> {
  const { error } = await getSupabase().from('wishes').delete().eq('id', id);
  if (error) throw error;
}

/** Вишлисты пользователя, новые сверху. */
export async function listWishesByOwner(ownerId: string): Promise<OwnedWish[]> {
  const { data, error } = await getSupabase()
    .from('wishes')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data as WishRow[]).map(toWish);
}

/** Сколько у владельца открытых вишлистов (для лимита). */
export async function countOpenWishes(ownerId: string): Promise<number> {
  return (await listWishesByOwner(ownerId)).filter((w) => !w.closed).length;
}

export function canManage(wish: OwnedWish, userId: string | null | undefined): boolean {
  return !!userId && wish.ownerId === userId;
}
