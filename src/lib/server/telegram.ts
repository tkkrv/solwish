import 'server-only';
import { customAlphabet } from 'nanoid';
import { getSupabase } from './supabase';
import { formatMoney } from '../money';
import { getSummary } from './contributions';
import { T, esc, pickLang } from './telegram-texts';
import type { Contribution, OwnedWish, Wish } from '../types';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
export const BOT_USERNAME = (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || '').replace(/^@/, '');
export const TELEGRAM_ENABLED = Boolean(BOT_TOKEN && BOT_USERNAME);

const newToken = customAlphabet('0123456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', 24);

export type Button = { text: string; url?: string; callback_data?: string; switch_inline_query?: string };
export type Keyboard = Button[][];

/** Вызов Bot API. Возвращает result или null при ошибке (ошибки только логируем). */
export async function tg<R = unknown>(method: string, payload: Record<string, unknown>): Promise<R | null> {
  if (!BOT_TOKEN) return null;
  const api = process.env.TELEGRAM_API_URL || 'https://api.telegram.org';
  try {
    const res = await fetch(`${api}/bot${BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; result?: R; description?: string } | null;
    if (!res.ok || !data?.ok) {
      console.error('[telegram]', method, res.status, data?.description || '');
      return null;
    }
    return (data.result ?? true) as R;
  } catch (err) {
    console.error('[telegram]', method, (err as Error).message);
    return null;
  }
}

/** Telegram не принимает кнопки-ссылки на http://localhost — в разработке отправляем без них. */
const publicUrl = (url: string) => /^https:\/\//.test(url);

export function keyboard(rows: Keyboard): { inline_keyboard: Keyboard } | undefined {
  const clean = rows.map((row) => row.filter((b) => !b.url || publicUrl(b.url))).filter((row) => row.length);
  return clean.length ? { inline_keyboard: clean } : undefined;
}

export function sendMessage(chatId: number, text: string, rows?: Keyboard, preview = false) {
  return tg('sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: !preview },
    reply_markup: rows ? keyboard(rows) : undefined,
  });
}

/** Одноразовая ссылка t.me/<bot>?start=<token> для привязки аккаунта к чату (действует 15 минут). */
export async function createLinkToken(userId: string): Promise<string> {
  const token = newToken();
  const { error } = await getSupabase()
    .from('telegram_link_tokens')
    .insert([{ token, user_id: userId, expires_at: new Date(Date.now() + 15 * 60_000).toISOString() }]);
  if (error) throw error;
  return `https://t.me/${BOT_USERNAME}?start=${token}`;
}

export async function isLinked(userId: string): Promise<boolean> {
  const { data, error } = await getSupabase().from('telegram_links').select('chat_id').eq('user_id', userId).limit(1);
  if (error) throw error;
  return Boolean(data?.length);
}

export async function unlink(userId: string) {
  const { error } = await getSupabase().from('telegram_links').delete().eq('user_id', userId);
  if (error) throw error;
}

export type TgLink = { user_id: string; chat_id: number; lang: string; created_at: string };

/** Чаты владельца вишлиста (обычно один). */
async function ownerChats(wish: OwnedWish): Promise<TgLink[]> {
  if (!TELEGRAM_ENABLED || !wish.ownerId) return [];
  const { data, error } = await getSupabase().from('telegram_links').select('*').eq('user_id', wish.ownerId);
  if (error) {
    console.error('[telegram] links', error.message);
    return [];
  }
  return (data || []) as TgLink[];
}

/** Сумма в валюте вишлиста. */
export const money = (wish: Wish, v: number) => formatMoney(v, wish.currency);

export const wishUrl = (site: string, wish: Wish) => `${site}/w/${wish.id}`;

/** Кнопки «Открыть» и «Поделиться» (поделиться = выбрать чат и вставить карточку вишлиста через inline-режим). */
export const wishButtons = (site: string, wish: Wish, t: (typeof T)['ru']): Button[] => [
  { text: t.btnOpen, url: wishUrl(site, wish) },
  { text: t.btnShare, switch_inline_query: wish.id },
];

/** Друг отметил «Я перевёл» — просим владельца проверить поступление и подтвердить. */
export async function notifyPending(wish: OwnedWish, c: Contribution, site: string) {
  for (const link of await ownerChats(wish)) {
    const t = T[pickLang(link.lang)];
    const text = [
      t.gift(esc(c.anonymous || !c.from ? t.anon : c.from), money(wish, c.amount), esc(wish.title)),
      c.msg ? `\n<i>«${esc(c.msg)}»</i>` : '',
    ].join('');
    await sendMessage(link.chat_id, text, [[{ text: t.btnConfirm, url: `${site}/w/${wish.id}/manage` }]]);
  }
}

/** После подтверждения: сообщаем, если подарок пересёк 50% или 100% цели. */
export async function notifyMilestone(wish: OwnedWish, before: number, site: string) {
  if (!(wish.goal > 0)) return;
  const after = (await getSummary(wish.id)).total;
  const crossed = (p: number) => before < wish.goal * p && after >= wish.goal * p;
  const kind = crossed(1) ? 'full' : crossed(0.5) ? 'half' : null;
  if (!kind) return;
  for (const link of await ownerChats(wish)) {
    const t = T[pickLang(link.lang)];
    await sendMessage(link.chat_id, t[kind](esc(wish.title), money(wish, after), money(wish, wish.goal)), [
      wishButtons(site, wish, t),
    ]);
  }
}
