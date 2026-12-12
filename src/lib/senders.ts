/**
 * Сколько разных отправителей за последние 30 дней (по имени в отметке «Я перевёл»).
 * Это приблизительно: банк считает по реальным счетам, а мы — по именам.
 * Общий подарок через организатора — один отправитель; отметки без имени считаем по отдельности.
 */
export function countSenders(
  list: { from: string; createdAt: string; status: string }[],
  now = Date.now()
): number {
  const since = now - 30 * 86_400_000;
  const names = new Set<string>();
  let unnamed = 0;
  for (const c of list) {
    if (c.status === 'rejected' || Date.parse(c.createdAt) < since) continue;
    const key = c.from.trim().toLowerCase().replace(/\s+/g, ' ');
    if (key) names.add(key);
    else unnamed++;
  }
  return names.size + unnamed;
}
