import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getUser } from '@/lib/server/auth';
import { TELEGRAM_ENABLED, createLinkToken, isLinked, unlink } from '@/lib/server/telegram';
import { apiError, handleServerError } from '@/lib/server/http';

/** Статус привязки Telegram для вошедшего пользователя. */
export async function GET(req: Request) {
  if (!TELEGRAM_ENABLED) return NextResponse.json({ enabled: false, linked: false });
  try {
    const user = await getUser(req);
    if (!user) return apiError('unauthorized', 401);
    return NextResponse.json({ enabled: true, linked: await isLinked(user.id) });
  } catch (err) {
    return handleServerError(err, 'GET /api/telegram/link');
  }
}

const body = z.object({ action: z.enum(['link', 'unlink']).default('link') });

/** Одноразовая ссылка на бота (или отключение уведомлений). */
export async function POST(req: Request) {
  if (!TELEGRAM_ENABLED) return apiError('not_found', 404);
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return apiError('invalid_input', 400);
  try {
    const user = await getUser(req);
    if (!user) return apiError('unauthorized', 401);
    if (parsed.data.action === 'unlink') {
      await unlink(user.id);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ url: await createLinkToken(user.id) });
  } catch (err) {
    return handleServerError(err, 'POST /api/telegram/link');
  }
}
