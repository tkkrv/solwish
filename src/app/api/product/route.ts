import { NextResponse } from 'next/server';
import { fetchProduct } from '@/lib/server/product';
import { apiError } from '@/lib/server/http';
import { clientIp, rateLimit } from '@/lib/server/rate-limit';
import { LIMITS } from '@/lib/config';

/** Название и цена товара по ссылке — для автозаполнения подарка в форме вишлиста. */
export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!rateLimit(`product:${ip}`, 20, 60_000) || !rateLimit(`product-day:${ip}`, 300, 86_400_000)) {
    return apiError('rate_limited', 429);
  }
  const url = new URL(req.url).searchParams.get('url')?.trim() || '';
  if (!url || url.length > LIMITS.urlMax || !/^https?:\/\//i.test(url)) return apiError('invalid_input', 400);
  try {
    const product = await fetchProduct(url);
    if (!product) return apiError('not_found', 404);
    return NextResponse.json({ product }, { headers: { 'Cache-Control': 'private, max-age=600' } });
  } catch (err) {
    console.warn('[product]', (err as Error).message);
    return apiError('not_found', 404);
  }
}
