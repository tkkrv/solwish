import { NextResponse } from 'next/server';
import { GoalChangeError, canManage, deleteWish, getWish, publicWish, updateWish } from '@/lib/server/wishes';
import { authorizeOwner } from '@/lib/server/owner';
import { getUser } from '@/lib/server/auth';
import { apiError, handleServerError } from '@/lib/server/http';
import { updateWishSchema } from '@/lib/validation';
import { moderate } from '@/lib/server/ai';

export async function GET(req: Request, ctx: RouteContext<'/api/wishes/[id]'>) {
  const { id } = await ctx.params;
  try {
    const wish = await getWish(id);
    if (!wish) return apiError('not_found', 404);
    const user = await getUser(req);
    return NextResponse.json({ wish: publicWish(wish), isOwner: canManage(wish, user?.id) });
  } catch (err) {
    return handleServerError(err, 'GET /api/wishes/[id]');
  }
}

export async function PATCH(req: Request, ctx: RouteContext<'/api/wishes/[id]'>) {
  const { id } = await ctx.params;
  const parsed = updateWishSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError('invalid_input', 400, { fields: parsed.error.issues.map((i) => i.path.join('.')) });
  try {
    const res = await authorizeOwner(req, id);
    if ('error' in res) return res.error;
    const p = parsed.data;
    const mod = await moderate([p.title, p.description, p.creatorName, p.payout?.note, ...(p.items || []).map((i) => i.title)]);
    if (!mod.ok) return apiError('moderation', 400, { reason: mod.reason });
    const wish = await updateWish(res.wish, p);
    return NextResponse.json({ wish: wish ? publicWish(wish) : null });
  } catch (err) {
    if (err instanceof GoalChangeError) return apiError('invalid_input', 400, { fields: ['goal'] });
    return handleServerError(err, 'PATCH /api/wishes/[id]');
  }
}

export async function DELETE(req: Request, ctx: RouteContext<'/api/wishes/[id]'>) {
  const { id } = await ctx.params;
  try {
    const res = await authorizeOwner(req, id);
    if ('error' in res) return res.error;
    await deleteWish(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleServerError(err, 'DELETE /api/wishes/[id]');
  }
}
