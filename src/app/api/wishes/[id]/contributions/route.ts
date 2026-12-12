import { NextResponse, after } from 'next/server';
import { getWish } from '@/lib/server/wishes';
import { createContribution, listForOwner } from '@/lib/server/contributions';
import { authorizeOwner } from '@/lib/server/owner';
import { notifyPending } from '@/lib/server/telegram';
import { getSiteUrl } from '@/lib/server/site';
import { apiError, handleServerError } from '@/lib/server/http';
import { clientIp, rateLimit } from '@/lib/server/rate-limit';
import { contributionSchema } from '@/lib/validation';
import { moderate } from '@/lib/server/ai';

/**
 * «Я перевёл»: друг отмечает, что перевёл деньги напрямую получателю, и оставляет открытку.
 * В прогресс подарок попадёт после подтверждения получателем. Вход не нужен.
 */
export async function POST(req: Request, ctx: RouteContext<'/api/wishes/[id]/contributions'>) {
  const { id } = await ctx.params;
  if (!rateLimit(`contrib:${clientIp(req)}`, 10, 10 * 60_000)) return apiError('rate_limited', 429);
  const parsed = contributionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError('invalid_input', 400, { fields: parsed.error.issues.map((i) => i.path.join('.')) });
  try {
    const wish = await getWish(id);
    if (!wish) return apiError('not_found', 404);
    if (wish.closed) return apiError('forbidden', 403, { reason: 'closed' });
    const mod = await moderate([parsed.data.from, parsed.data.message]);
    if (!mod.ok) return apiError('moderation', 400, { reason: mod.reason });
    const contribution = await createContribution(wish, parsed.data);
    const site = await getSiteUrl();
    // Уведомление владельцу в Telegram — после ответа, не задерживая друга.
    after(() => notifyPending(wish, contribution, site).catch((e) => console.error('[notify]', e)));
    return NextResponse.json({ contribution }, { status: 201 });
  } catch (err) {
    return handleServerError(err, 'POST /api/wishes/[id]/contributions');
  }
}

/** Все отметки для владельца (ожидающие, подтверждённые, отклонённые). */
export async function GET(req: Request, ctx: RouteContext<'/api/wishes/[id]/contributions'>) {
  const { id } = await ctx.params;
  try {
    const res = await authorizeOwner(req, id);
    if ('error' in res) return res.error;
    return NextResponse.json({ contributions: await listForOwner(id) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return handleServerError(err, 'GET /api/wishes/[id]/contributions');
  }
}
