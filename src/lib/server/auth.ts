import 'server-only';
import { getSupabase } from './supabase';

export interface AuthUser {
  id: string;
  email: string | null;
}

/**
 * Пользователь из заголовка `Authorization: Bearer <access_token>` (Supabase Auth, вход по почте).
 * null — не вошёл или токен недействителен.
 */
export async function getUser(req: Request): Promise<AuthUser | null> {
  const header = req.headers.get('authorization') || '';
  const token = header.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;
  const { data, error } = await getSupabase().auth.getUser(token);
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null };
}
