import { POLICY } from '@/lib/config';
import { NextResponse } from 'next/server';
import { createWishSchema } from '@/lib/validation';
import { createWish, publicWish, countOpenWishes } from '@/lib/server/wishes';
import { getUser } from '@/lib/server/auth';
import { apiError, handleServerError } from '@/lib/server/http';
import { clientIp, rateLimit } from '@/lib/server/rate-limit';
import { moderate } from '@/lib/server/ai';

/** Создать вишлист. Нужен вход по почте: владелец потом управляет вишлистом и подтверждает переводы. */
export async function POST(req: Request) {
  if (!rateLimit(`create:${clientIp(req)}`, 10, 10 * 60_000)) return apiError('rate_limited', 429);
  const parsed = createWishSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return apiError('invalid_input', 400, { fields: parsed.error.issues.map((i) => i.path.join('.')) });
  }
  const input = parsed.data;
  try {
    const user = await getUser(req);
    if (!user) return apiError('unauthorized', 401);
    // Защита от злоупотреблений: не больше N открытых вишлистов на аккаунт.
    if ((await countOpenWishes(user.id)) >= POLICY.maxOpenWishes) {
      return apiError('limit_reached', 409, { max: POLICY.maxOpenWishes });
    }
    // Вишлист публичный: проверяем тексты (словарь + AI, если включён).
    const mod = await moderate([
      input.title,
      input.description,
      input.creatorName,
      input.payout.note,
      ...(input.items || []).map((i) => i.title),
    ]);
    if (!mod.ok) return apiError('moderation', 400, { reason: mod.reason });
    const wish = await createWish(input, user.id);
    return NextResponse.json({ wish: publicWish(wish) }, { status: 201 });
  } catch (err) {
    return handleServerError(err, 'POST /api/wishes');
  }
}
