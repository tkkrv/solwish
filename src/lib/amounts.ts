import { LIMITS } from './config';
import { roundNice } from './money';

/** Подсказки сумм от цели: 10%, 25%, 50% и «закрыть остаток». */
export function suggestedAmounts(goal: number, remaining: number): number[] {
  const set = new Set<number>();
  for (const share of [0.1, 0.25, 0.5]) {
    const v = roundNice(goal * share);
    if (v >= LIMITS.minGift && v <= LIMITS.maxGift) set.add(v);
  }
  const rest = Math.round(remaining);
  if (rest >= LIMITS.minGift && rest <= LIMITS.maxGift) set.add(rest);
  if (set.size === 0) set.add(Math.max(LIMITS.minGift, roundNice(goal)));
  return [...set].sort((a, b) => a - b).slice(0, 4);
}
