import { NextResponse } from 'next/server';
import { listWishesByOwner, publicWish } from '@/lib/server/wishes';
import { statsFor } from '@/lib/server/contributions';
import { getUser } from '@/lib/server/auth';
import { apiError, handleServerError } from '@/lib/server/http';

/** Вишлисты вошедшего пользователя с итогами: собрано, подарков, ждут подтверждения. */
export async function GET(req: Request) {
  try {
    const user = await getUser(req);
    if (!user) return apiError('unauthorized', 401);
    const wishes = await listWishesByOwner(user.id);
    const stats = await statsFor(wishes.map((w) => w.id));
    return NextResponse.json(
      { wishes: wishes.map((w) => ({ ...publicWish(w), stats: stats[w.id] })) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return handleServerError(err, 'GET /api/my/wishes');
  }
}
