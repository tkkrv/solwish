import { NextResponse } from 'next/server';
import { getWish, publicWish } from '@/lib/server/wishes';
import { computeProgress } from '@/lib/progress';
import { getSummary, listReservations } from '@/lib/server/contributions';
import { apiError, handleServerError } from '@/lib/server/http';

/** Публичные данные страницы вишлиста: открытки (без сумм), итоги, сколько ждут подтверждения, брони. */
export async function GET(_req: Request, ctx: RouteContext<'/api/wishes/[id]/gifts'>) {
  const { id } = await ctx.params;
  try {
    const wish = await getWish(id);
    if (!wish) return apiError('not_found', 404);
    const [summary, reservations] = await Promise.all([getSummary(id), listReservations(id)]);
    // Кто сколько подарил, видит только владелец (на странице управления). Наружу — только итоги.
    const { perItem } = computeProgress(publicWish(wish), summary.gifts);
    const gifts = summary.gifts.map((g) => ({ ...g, amount: 0 }));
    return NextResponse.json(
      { ...summary, gifts, perItem, amountsHidden: true, reservations },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return handleServerError(err, 'GET /api/wishes/[id]/gifts');
  }
}
