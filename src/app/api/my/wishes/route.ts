import { NextResponse } from 'next/server';
import { listWishesByOwner, publicWish } from '@/lib/server/wishes';
import { sendersLast30, statsFor } from '@/lib/server/contributions';
import { getUser } from '@/lib/server/auth';
import { apiError, handleServerError } from '@/lib/server/http';

/** Вишлисты вошедшего пользователя с итогами: собрано, подарков, ждут подтверждения. */
export async function GET(req: Request) {
  try {
    const user = await getUser(req);
    if (!user) return apiError('unauthorized', 401);
    const wishes = await listWishesByOwner(user.id);
    const ids = wishes.map((w) => w.id);
    const [stats, senders30] = await Promise.all([statsFor(ids), sendersLast30(ids)]);
    return NextResponse.json(
      { wishes: wishes.map((w) => ({ ...publicWish(w), stats: stats[w.id] })), senders30 },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return handleServerError(err, 'GET /api/my/wishes');
  }
}
