import { NextResponse } from 'next/server';
import { fetchProduct } from '@/lib/server/product';
import { apiError } from '@/lib/server/http';
import { clientIp, rateLimit } from '@/lib/server/rate-limit';
import { cleanProductUrl } from '@/lib/product-parse';

/** Название и цена товара по ссылке — для автозаполнения подарка в форме вишлиста. */
export async function GET(req: Request) {
  const ip = clientIp(req);
  if (!rateLimit(`product:${ip}`, 20, 60_000) || !rateLimit(`product-day:${ip}`, 300, 86_400_000)) {
    return apiError('rate_limited', 429);
  }
  const params = new URL(req.url).searchParams;
  const url = cleanProductUrl(params.get('url') || '');
  const currency = (params.get('currency') || 'KZT').toUpperCase();
  if (!url || url.length > 2000 || !/^https?:\/\//i.test(url)) return apiError('invalid_input', 400);
  try {
    const product = await fetchProduct(url, currency);
    if (!product) return apiError('not_found', 404);
    return NextResponse.json({ product }, { headers: { 'Cache-Control': 'private, max-age=600' } });
  } catch (err) {
    console.warn('[product]', (err as Error).message);
    return apiError('not_found', 404);
  }
}
