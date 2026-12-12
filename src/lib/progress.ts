import type { Contribution, Wish } from './types';

export interface Progress {
  /** Собрано (подтверждено получателем) в валюте вишлиста. */
  raised: number;
  goal: number;
  count: number;
  /** Собрано по каждому желанию. */
  perItem: Record<string, number>;
}

export function computeProgress(wish: Wish, gifts: Contribution[]): Progress {
  const perItem: Record<string, number> = {};
  let raised = 0;
  for (const g of gifts) {
    if (g.status !== 'confirmed') continue;
    raised += g.amount;
    if (g.itemId && wish.items.some((i) => i.id === g.itemId)) {
      perItem[g.itemId] = (perItem[g.itemId] || 0) + g.amount;
    }
  }
  return { raised, goal: wish.goal, count: gifts.filter((g) => g.status === 'confirmed').length, perItem };
}

/** Дней до события (0 = сегодня, отрицательное = прошло). */
export function daysUntil(eventDate: string | null, now = new Date()): number | null {
  if (!eventDate) return null;
  const target = Date.parse(`${eventDate}T00:00:00`);
  if (Number.isNaN(target)) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / 86_400_000);
}
