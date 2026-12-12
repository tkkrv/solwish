/**
 * Название и цена товара со страницы магазина: JSON-LD (schema.org Product), Open Graph / product:price,
 * microdata itemprop="price". Если страница недоступна — название из адреса (Kaspi, Wildberries и т. п. кладут его в URL).
 */

export interface ProductInfo {
  title: string;
  price: number | null;
  currency: string | null;
  /** Откуда взяли данные: страница или только адрес. */
  source: 'page' | 'url';
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

function decode(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z#0-9]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

/** «129 990 ₸», «129990.00», «1,299.99», «12 990,50» → число. */
export function parsePrice(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : null;
  if (typeof v !== 'string') return null;
  let s = v.replace(/[\s  ]/g, '').replace(/[^\d.,]/g, '');
  if (!s) return null;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  const dec = Math.max(lastDot, lastComma);
  // Разделитель дробной части — последний знак, если после него 1–2 цифры.
  if (dec >= 0 && s.length - dec - 1 <= 2) {
    s = s.slice(0, dec).replace(/[.,]/g, '') + '.' + s.slice(dec + 1);
  } else {
    s = s.replace(/[.,]/g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function normCurrency(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().toUpperCase();
  if (s === '₸' || s === 'KZT' || s === 'ТГ' || s === 'ТЕНГЕ') return 'KZT';
  if (s === '₽' || s === 'RUB' || s === 'RUR' || s === 'РУБ') return 'RUB';
  if (s === '$' || s === 'USD') return 'USD';
  if (s === '€' || s === 'EUR') return 'EUR';
  return /^[A-Z]{3}$/.test(s) ? s : null;
}

function meta(html: string, key: string): string | null {
  const k = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${k}["'][^>]*content=["']([^"']*)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name|itemprop)=["']${k}["']`, 'i');
  const m = html.match(re1) || html.match(re2);
  return m ? decode(m[1]) : null;
}

/** Microdata на любом теге: <span itemprop="price" content="129990">. */
function itemprop(html: string, key: string): string | null {
  const m =
    html.match(new RegExp(`itemprop=["']${key}["'][^>]*content=["']([^"']+)["']`, 'i')) ||
    html.match(new RegExp(`content=["']([^"']+)["'][^>]*itemprop=["']${key}["']`, 'i'));
  return m ? decode(m[1]) : null;
}

type Json = Record<string, unknown>;

function* walk(node: unknown): Generator<Json> {
  if (Array.isArray(node)) for (const x of node) yield* walk(x);
  else if (node && typeof node === 'object') {
    const o = node as Json;
    yield o;
    if (o['@graph']) yield* walk(o['@graph']);
  }
}

function isProduct(o: Json): boolean {
  const t = o['@type'];
  return t === 'Product' || (Array.isArray(t) && t.includes('Product'));
}

function fromJsonLd(html: string): { title?: string; price?: number | null; currency?: string | null } {
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    let data: unknown;
    try {
      data = JSON.parse(m[1].trim());
    } catch {
      continue;
    }
    for (const o of walk(data)) {
      if (!isProduct(o)) continue;
      const offersRaw = o.offers;
      const offers = (Array.isArray(offersRaw) ? offersRaw : offersRaw ? [offersRaw] : []) as Json[];
      let price: number | null = null;
      let currency: string | null = null;
      for (const of of offers) {
        price = parsePrice(of.price ?? of.lowPrice ?? (of.priceSpecification as Json | undefined)?.price);
        currency = normCurrency(of.priceCurrency ?? (of.priceSpecification as Json | undefined)?.priceCurrency);
        if (price) break;
      }
      return { title: typeof o.name === 'string' ? decode(o.name) : undefined, price, currency };
    }
  }
  return {};
}

/** Название из адреса: последний «говорящий» кусок пути без id. */
export function titleFromUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return '';
  }
  const parts = u.pathname
    .split('/')
    .map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    })
    .filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i].replace(/\.(html?|php|aspx?)$/i, '');
    const words = p.split(/[-_+]+/).filter((w) => w && !/^[a-z]?\d{5,}[a-z]?$/i.test(w));
    if (words.length >= 2 && words.some((w) => /[a-zа-яё]{2,}/i.test(w))) {
      const s = words.join(' ').replace(/\s+/g, ' ').trim();
      return (s.charAt(0).toUpperCase() + s.slice(1)).slice(0, 80);
    }
  }
  return '';
}

/** Хвост вида « — купить в Алматы | Kaspi Магазин» убираем. */
function cleanTitle(s: string): string {
  return s
    .replace(/\s*[|–—-]\s*(купить|kaspi|магазин|интернет-магазин|wildberries|ozon)[^|–—]*$/i, '')
    .replace(/^купить\s+/i, '')
    .replace(/\s+(—|-)\s+купить.*$/i, '')
    // «… в Алматы - цены, купить в интернет-магазине …», «… | отзывы, описание»
    .replace(/\s+(в|во)\s+[А-ЯЁA-Z][\wа-яё-]*\s*[-–—|,:]\s*(цен|купить|интернет|заказ|отзыв|доставк).*$/i, '')
    .replace(/\s*[-–—|,:]\s*(цены|цена|купить|интернет[- ]?магазин|отзывы|доставка|характеристики)\b.*$/i, '')
    .trim()
    .slice(0, 80);
}

/**
 * Запасной вариант, когда магазин не размечает товар по стандарту: data-price="9990" или "price": 9990
 * в данных аналитики. Берём, только если на странице одно-единственное значение — иначе можно схватить чужую цену.
 */
function looseOnePrice(html: string): number | null {
  for (const re of [/data-price=["']([\d\s.,]+)["']/gi, /["']price["']\s*:\s*["']?(\d[\d.]*)["']?\s*[,}]/gi]) {
    const values = new Set<number>();
    for (const m of html.matchAll(re)) {
      const v = parsePrice(m[1]);
      if (v) values.add(v);
      if (values.size > 1) break;
    }
    if (values.size === 1) return [...values][0];
  }
  return null;
}

/** Валюта по домену магазина, когда страница её не назвала. */
function currencyByHost(url: string): string | null {
  try {
    const h = new URL(url).hostname;
    if (/\.kz$/i.test(h)) return 'KZT';
    if (/\.ru$/i.test(h)) return 'RUB';
  } catch {
    // нет
  }
  return null;
}

export function parseProduct(html: string, url: string): ProductInfo | null {
  if (html) {
    const ld = fromJsonLd(html);
    const ogTitle = meta(html, 'og:title');
    const titleTag = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    const title = cleanTitle(ld.title || ogTitle || (titleTag ? decode(titleTag[1]) : '') || titleFromUrl(url));
    const price =
      ld.price ??
      parsePrice(meta(html, 'product:price:amount') ?? meta(html, 'og:price:amount') ?? itemprop(html, 'price')) ??
      looseOnePrice(html) ??
      null;
    const currency =
      ld.currency ??
      normCurrency(meta(html, 'product:price:currency') ?? meta(html, 'og:price:currency') ?? itemprop(html, 'priceCurrency')) ??
      (price ? currencyByHost(url) : null);
    if (title || price) return { title, price, currency: currency ?? null, source: 'page' };
  }
  const title = titleFromUrl(url);
  return title ? { title, price: null, currency: null, source: 'url' } : null;
}

const TRACKING = /^(utm_[a-z]+|gclid|gbraid|wbraid|fbclid|yclid|_openstat|srsltid|ref_?src|from)$/i;

/**
 * Ссылка как её вставили → аккуратная: добавляем https:// («kaspi.kz/shop/…»), убираем рекламные метки
 * (utm, gclid…), чтобы ссылка была короче и не упиралась в лимит длины.
 */
export function cleanProductUrl(raw: string): string {
  let v = raw.trim();
  if (!v) return v;
  if (!/^https?:\/\//i.test(v)) {
    if (!/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/|\?|$)/i.test(v)) return raw;
    v = `https://${v}`;
  }
  try {
    const u = new URL(v);
    for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
    u.hash = '';
    return u.toString();
  } catch {
    return raw;
  }
}

/** Wildberries: товар собирается в браузере, данные берём из их публичной карточки по номеру товара. */
export function wildberriesId(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/(^|\.)(wildberries\.(ru|kz|by|am|kg|uz)|wb\.ru)$/i.test(u.hostname)) return null;
    return u.pathname.match(/\/catalog\/(\d{5,12})\//)?.[1] ?? null;
  } catch {
    return null;
  }
}

export function parseWildberriesCard(json: unknown, currency: string): ProductInfo | null {
  const products = (json as { products?: unknown; data?: { products?: unknown } })?.products ?? (json as { data?: { products?: unknown } })?.data?.products;
  const p = Array.isArray(products) ? (products[0] as Record<string, unknown>) : null;
  if (!p) return null;
  const name = typeof p.name === 'string' ? p.name : '';
  const brand = typeof p.brand === 'string' ? p.brand : '';
  let cents: number | null = null;
  const sizes = Array.isArray(p.sizes) ? (p.sizes as Record<string, unknown>[]) : [];
  for (const s of sizes) {
    const pr = s.price as Record<string, unknown> | undefined;
    const v = Number(pr?.product ?? pr?.total);
    if (v > 0) {
      cents = v;
      break;
    }
  }
  if (!cents && Number(p.salePriceU) > 0) cents = Number(p.salePriceU);
  const title = decode([brand, name].filter(Boolean).join(' ')).slice(0, 80);
  if (!title && !cents) return null;
  return { title, price: cents ? Math.round(cents / 100) : null, currency: cents ? currency : null, source: 'page' };
}
