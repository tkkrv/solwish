import { NextResponse } from 'next/server';
import { searchSteam } from '@/lib/server/steam';
import { apiError } from '@/lib/server/http';
import { clientIp, rateLimit } from '@/lib/server/rate-limit';

/** Поиск игры в Steam для подарка: название, цена в валюте вишлиста, картинка. */
export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!rateLimit(`steam:${ip}`, 40, 60_000)) return apiError('rate_limited', 429);
  const params = new URL(req.url).searchParams;
  const q = (params.get('q') || '').trim();
  const currency = (params.get('currency') || 'KZT').toUpperCase();
  if (q.length < 2 || q.length > 80) return apiError('invalid_input', 400);
  try {
    const games = await searchSteam(q, currency);
    return NextResponse.json({ games }, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (err) {
    console.warn('[steam search]', (err as Error).message);
    return apiError('server_error', 502);
  }
}
