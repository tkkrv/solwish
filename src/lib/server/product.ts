import 'server-only';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { steamAppId, steamProduct } from './steam';
import { cleanProductUrl, parseProduct, parseWildberriesCard, wildberriesId, type ProductInfo } from '@/lib/product-parse';

/**
 * Загружает страницу товара и достаёт название и цену.
 * Защита от SSRF: только http(s), стандартные порты, без адресов локальной сети, редиректы проверяем вручную.
 */

const TIMEOUT_MS = 6_000;
const MAX_BYTES = 1_500_000;
const MAX_REDIRECTS = 3;

function privateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80')) return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? privateIp(mapped[1]) : false;
  }
  const [a, b] = ip.split('.').map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

async function safeUrl(raw: string): Promise<URL | null> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.port && url.port !== '80' && url.port !== '443') return null;
  if (url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!host.includes('.') && !isIP(host)) return null;
  try {
    const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => privateIp(a.address))) return null;
  } catch {
    return null;
  }
  return url;
}

async function readLimited(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  reader.cancel().catch(() => {});
  const buf = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) {
    buf.set(c.subarray(0, Math.min(c.length, size - off)), off);
    off += c.length;
    if (off >= size) break;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(buf);
}

/** Wildberries: публичная карточка товара (страница сама по себе пустая, всё рисует браузер). */
async function fetchWildberries(id: string, want: string): Promise<ProductInfo | null> {
  const curr = want === 'KZT' ? 'kzt' : 'rub';
  for (const v of ['v4', 'v2']) {
    try {
      const res = await fetch(`https://card.wb.ru/cards/${v}/detail?appType=1&curr=${curr}&dest=-1257786&nm=${id}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) continue;
      const info = parseWildberriesCard(await res.json(), curr.toUpperCase());
      if (info) return info;
    } catch {
      // пробуем следующую версию
    }
  }
  return null;
}

export async function fetchProduct(raw: string, wantCurrency = 'KZT'): Promise<ProductInfo | null> {
  const clean = cleanProductUrl(raw);
  const steam = steamAppId(clean);
  if (steam) {
    const info = await steamProduct(steam, wantCurrency).catch(() => null);
    if (info) return info;
  }
  const wb = wildberriesId(clean);
  if (wb) {
    const info = await fetchWildberries(wb, wantCurrency);
    if (info) return info;
  }
  let current = clean;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const url = await safeUrl(current);
    if (!url) return null;
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SolWishBot/1.0; +https://solwish.com)',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'ru-RU,ru;q=0.9,kk;q=0.8,en;q=0.7',
      },
    });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get('location');
      res.body?.cancel().catch(() => {});
      if (!next) return null;
      current = new URL(next, url).toString();
      continue;
    }
    // Даже если сайт ответил ошибкой (например, защита от ботов), название ещё можно взять из адреса.
    const type = res.headers.get('content-type') || '';
    const html = res.ok && /html/i.test(type) ? await readLimited(res) : '';
    if (!html) res.body?.cancel().catch(() => {});
    return parseProduct(html, url.toString());
  }
  return null;
}
