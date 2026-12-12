'use client';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null | undefined;

/**
 * Браузерный клиент Supabase — только для входа по почте (сессия хранится в браузере).
 * Данные сайт по-прежнему получает через свой API, а не из базы напрямую.
 */
export function getBrowserSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  client = url && key ? createClient(url, key, { auth: { persistSession: true, detectSessionInUrl: true } }) : null;
  return client;
}
