import 'server-only';
import { getUser } from './auth';
import { apiError } from './http';
import { canManage, getWish } from './wishes';

/** Проверяет вход и права владельца. Возвращает вишлист или готовый ответ с ошибкой. */
export async function authorizeOwner(req: Request, id: string) {
  const user = await getUser(req);
  if (!user) return { error: apiError('unauthorized', 401) };
  const wish = await getWish(id);
  if (!wish) return { error: apiError('not_found', 404) };
  if (!canManage(wish, user.id)) return { error: apiError('forbidden', 403) };
  return { wish, user };
}
