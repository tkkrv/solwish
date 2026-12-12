import { NextResponse, after } from 'next/server';
import { z } from 'zod';
import { decideContribution, getSummary } from '@/lib/server/contributions';
import { authorizeOwner } from '@/lib/server/owner';
import { notifyMilestone } from '@/lib/server/telegram';
import { getSiteUrl } from '@/lib/server/site';
import { apiError, handleServerError } from '@/lib/server/http';
import { uuidSchema } from '@/lib/validation';

const body = z.object({ status: z.enum(['confirmed', 'rejected', 'pending']) });

/** Владелец подтверждает («деньги пришли»), отклоняет или возвращает в ожидание. */
export async function PATCH(req: Request, ctx: RouteContext<'/api/wishes/[id]/contributions/[cid]'>) {
  const { id, cid } = await ctx.params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !uuidSchema.safeParse(cid).success) return apiError('invalid_input', 400);
  try {
    const res = await authorizeOwner(req, id);
    if ('error' in res) return res.error;
    const before = parsed.data.status === 'confirmed' ? (await getSummary(id)).total : null;
    const contribution = await decideContribution(id, cid, parsed.data.status);
    if (!contribution) return apiError('not_found', 404);
    if (before !== null) {
      const site = await getSiteUrl();
      after(() => notifyMilestone(res.wish, before, site).catch((e) => console.error('[notify]', e)));
    }
    return NextResponse.json({ contribution });
  } catch (err) {
    return handleServerError(err, 'PATCH /api/wishes/[id]/contributions/[cid]');
  }
}
