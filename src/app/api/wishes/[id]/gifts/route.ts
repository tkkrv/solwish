import { NextResponse } from 'next/server';
import { getWish } from '@/lib/server/wishes';
import { getSummary, listReservations } from '@/lib/server/contributions';
import { apiError, handleServerError } from '@/lib/server/http';

/** Публичные данные страницы вишлиста: подтверждённые подарки, сколько ждут подтверждения, брони. */
export async function GET(_req: Request, ctx: RouteContext<'/api/wishes/[id]/gifts'>) {
  const { id } = await ctx.params;
  try {
    const wish = await getWish(id);
    if (!wish) return apiError('not_found', 404);
    const [summary, reservations] = await Promise.all([getSummary(id), listReservations(id)]);
    return NextResponse.json({ ...summary, reservations }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return handleServerError(err, 'GET /api/wishes/[id]/gifts');
  }
}
