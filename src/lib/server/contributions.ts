import 'server-only';
import { customAlphabet } from 'nanoid';
import { getSupabase } from './supabase';
import { isClean } from '../moderation';
import { isCurrency, DEFAULT_CURRENCY } from '../money';
import type { Contribution, ContributionsSummary, ContributionStatus, Reservation, Wish } from '../types';

interface ContributionRow {
  id: string;
  wish_id: string;
  item_id: string | null;
  amount: number | string;
  currency: string;
  from_name: string;
  message: string;
  anonymous: boolean;
  group_size?: number | null;
  status: ContributionStatus;
  created_at: string;
}

function toContribution(r: ContributionRow, opts: { reveal?: boolean } = {}): Contribution {
  // Публично грубые тексты скрываем (на всякий случай: они проверяются и при отправке).
  const clean = opts.reveal || isClean(r.message, r.from_name);
  return {
    id: r.id,
    wishId: r.wish_id,
    itemId: r.item_id,
    amount: Number(r.amount),
    currency: isCurrency(r.currency) ? r.currency : DEFAULT_CURRENCY,
    // Анонимно = скрыто от всех, кроме получателя (ему имя нужно, чтобы сверить перевод).
    from: (r.anonymous && !opts.reveal) || !clean ? '' : r.from_name,
    msg: clean ? r.message : '',
    anonymous: r.anonymous,
    groupSize: r.group_size ?? null,
    status: r.status,
    createdAt: r.created_at,
    hidden: !clean,
  };
}

/** Публичная сводка: подтверждённые подарки (стена открыток) и сколько ждут подтверждения. */
export async function getSummary(wishId: string): Promise<ContributionsSummary> {
  const { data, error } = await getSupabase()
    .from('contributions')
    .select('*')
    .eq('wish_id', wishId)
    .in('status', ['confirmed', 'pending'])
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  const rows = (data || []) as ContributionRow[];
  const gifts = rows.filter((r) => r.status === 'confirmed').map((r) => toContribution(r));
  return {
    gifts,
    count: gifts.length,
    total: Math.round(gifts.reduce((s, g) => s + g.amount, 0) * 100) / 100,
    pending: rows.length - gifts.length,
  };
}

/** Все отметки для владельца (включая ожидающие и отклонённые), без скрытия текста. */
export async function listForOwner(wishId: string): Promise<Contribution[]> {
  const { data, error } = await getSupabase()
    .from('contributions')
    .select('*')
    .eq('wish_id', wishId)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return ((data || []) as ContributionRow[]).map((r) => toContribution(r, { reveal: true }));
}

/** Итоги по нескольким вишлистам: собрано (подтверждено), число подарков и ожидающих. */
export async function statsFor(wishIds: string[]): Promise<Record<string, { raised: number; count: number; pending: number }>> {
  if (!wishIds.length) return {};
  const { data, error } = await getSupabase()
    .from('contributions')
    .select('wish_id, amount, status')
    .in('wish_id', wishIds)
    .in('status', ['confirmed', 'pending']);
  if (error) throw error;
  const out: Record<string, { raised: number; count: number; pending: number }> = {};
  for (const id of wishIds) out[id] = { raised: 0, count: 0, pending: 0 };
  for (const r of (data || []) as { wish_id: string; amount: number | string; status: string }[]) {
    const s = out[r.wish_id];
    if (!s) continue;
    if (r.status === 'pending') s.pending++;
    else {
      s.count++;
      s.raised += Number(r.amount);
    }
  }
  return out;
}

export async function createContribution(
  wish: Wish,
  input: { amount: number; itemId?: string | null; from: string; message: string; anonymous: boolean; groupSize?: number | null }
): Promise<Contribution> {
  const itemId = input.itemId && wish.items.some((i) => i.id === input.itemId) ? input.itemId : null;
  const { data, error } = await getSupabase()
    .from('contributions')
    .insert([
      {
        wish_id: wish.id,
        item_id: itemId,
        amount: Math.round(input.amount * 100) / 100,
        currency: wish.currency,
        from_name: input.from,
        message: input.message,
        anonymous: input.anonymous,
        ...(input.groupSize ? { group_size: input.groupSize } : {}),
      },
    ])
    .select()
    .single();
  if (error) throw error;
  return toContribution(data as ContributionRow, { reveal: true });
}

/** Владелец подтверждает или отклоняет отметку «Я перевёл». */
export async function decideContribution(wishId: string, id: string, status: 'confirmed' | 'rejected' | 'pending') {
  const { data, error } = await getSupabase()
    .from('contributions')
    .update({ status, decided_at: status === 'pending' ? null : new Date().toISOString() })
    .eq('id', id)
    .eq('wish_id', wishId)
    .select()
    .maybeSingle();
  if (error) throw error;
  return data ? toContribution(data as ContributionRow, { reveal: true }) : null;
}

export async function getContribution(id: string): Promise<Contribution | null> {
  const { data, error } = await getSupabase().from('contributions').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? toContribution(data as ContributionRow) : null;
}

// ---------- Брони «Я дарю это» ----------

const newToken = customAlphabet('0123456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', 24);

export async function listReservations(wishId: string): Promise<Reservation[]> {
  const { data, error } = await getSupabase()
    .from('reservations')
    .select('item_id, name, created_at')
    .eq('wish_id', wishId);
  if (error) throw error;
  return ((data || []) as { item_id: string; name: string; created_at: string }[]).map((r) => ({
    itemId: r.item_id,
    name: r.name,
    createdAt: r.created_at,
  }));
}

export class AlreadyReservedError extends Error {}

/** Бронь подарка. Возвращает секрет, по которому её можно снять (хранится в браузере бронировавшего). */
export async function reserveItem(wishId: string, itemId: string, name: string): Promise<string> {
  const token = newToken();
  const { error } = await getSupabase().from('reservations').insert([{ wish_id: wishId, item_id: itemId, name, token }]);
  if (error) {
    if (error.code === '23505') throw new AlreadyReservedError();
    throw error;
  }
  return token;
}

/** Снять бронь: тот, кто бронировал (по секрету), или владелец (token = null). */
export async function cancelReservation(wishId: string, itemId: string, token: string | null): Promise<boolean> {
  let q = getSupabase().from('reservations').delete().eq('wish_id', wishId).eq('item_id', itemId);
  if (token) q = q.eq('token', token);
  const { data, error } = await q.select('item_id');
  if (error) throw error;
  return Boolean(data?.length);
}

/** Открытка для публичной страницы: подтверждённая или ожидающая (отклонённые не показываем). */
export async function getCard(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const card = await getContribution(id);
  if (!card || card.status === 'rejected') return null;
  const { getWish, publicWish } = await import('./wishes');
  const wish = await getWish(card.wishId);
  if (!wish) return null;
  return { card, wish: publicWish(wish) };
}

/** Разные отправители за 30 дней по всем вишлистам владельца (счёт у него один). */
export async function sendersLast30(wishIds: string[]): Promise<number> {
  if (!wishIds.length) return 0;
  const { countSenders } = await import('../senders');
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data, error } = await getSupabase()
    .from('contributions')
    .select('from_name, created_at, status')
    .in('wish_id', wishIds)
    .gte('created_at', since);
  if (error) throw error;
  return countSenders(
    ((data || []) as { from_name: string; created_at: string; status: string }[]).map((r) => ({
      from: r.from_name,
      createdAt: r.created_at,
      status: r.status,
    }))
  );
}
