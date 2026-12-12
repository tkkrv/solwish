import { NextResponse } from 'next/server';
import { getUser } from '@/lib/server/auth';
import { canManage, getWish } from '@/lib/server/wishes';
import { AlreadyReservedError, cancelReservation, reserveItem } from '@/lib/server/contributions';
import { apiError, handleServerError } from '@/lib/server/http';
import { clientIp, rateLimit } from '@/lib/server/rate-limit';
import { reservationSchema } from '@/lib/validation';
import { checkText } from '@/lib/moderation';

/** «Я дарю это»: бронь подарка из списка, чтобы никто не купил второй такой же. */
export async function POST(req: Request, ctx: RouteContext<'/api/wishes/[id]/reservations'>) {
  const { id } = await ctx.params;
  if (!rateLimit(`reserve:${clientIp(req)}`, 20, 10 * 60_000)) return apiError('rate_limited', 429);
  const parsed = reservationSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError('invalid_input', 400);
  if (!checkText(parsed.data.name).ok) return apiError('moderation', 400);
  try {
    const wish = await getWish(id);
    if (!wish) return apiError('not_found', 404);
    if (wish.closed) return apiError('forbidden', 403, { reason: 'closed' });
    if (!wish.items.some((i) => i.id === parsed.data.itemId)) return apiError('not_found', 404);
    const token = await reserveItem(id, parsed.data.itemId, parsed.data.name);
    return NextResponse.json({ token }, { status: 201 });
  } catch (err) {
    if (err instanceof AlreadyReservedError) return apiError('already_reserved', 409);
    return handleServerError(err, 'POST /api/wishes/[id]/reservations');
  }
}

/** Снять бронь: тот, кто бронировал (?token=…), или владелец вишлиста (вход по почте). */
export async function DELETE(req: Request, ctx: RouteContext<'/api/wishes/[id]/reservations'>) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const itemId = url.searchParams.get('item') || '';
  const token = url.searchParams.get('token');
  if (!/^i\d{1,3}$/.test(itemId)) return apiError('invalid_input', 400);
  try {
    if (!token) {
      const user = await getUser(req);
      const wish = await getWish(id);
      if (!wish) return apiError('not_found', 404);
      if (!canManage(wish, user?.id)) return apiError('forbidden', 403);
    }
    const ok = await cancelReservation(id, itemId, token);
    return ok ? NextResponse.json({ ok: true }) : apiError('not_found', 404);
  } catch (err) {
    return handleServerError(err, 'DELETE /api/wishes/[id]/reservations');
  }
}
