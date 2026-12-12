import 'server-only';
import type { ProductInfo } from '@/lib/product-parse';

/** Steam: поиск игр и цена по публичному API магазина, в регионе под валюту вишлиста. */

const TIMEOUT_MS = 6_000;
const API = 'https://store.steampowered.com/api';

/** Регион Steam, где цены в нужной валюте. */
function region(currency: string): { cc: string; currency: string } {
  switch (currency) {
    case 'RUB':
      return { cc: 'ru', currency: 'RUB' };
    case 'USD':
      return { cc: 'us', currency: 'USD' };
    case 'EUR':
      return { cc: 'de', currency: 'EUR' };
    default:
      return { cc: 'kz', currency: 'KZT' };
  }
}

export interface SteamGame {
  id: number;
  name: string;
  /** null — цены нет (бесплатная игра или не продаётся в этом регионе). */
  price: number | null;
  currency: string | null;
  image: string;
  url: string;
}

export const steamAppUrl = (id: number | string) => `https://store.steampowered.com/app/${id}/`;

export function steamAppId(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/(^|\.)steampowered\.com$/i.test(u.hostname) && !/(^|\.)steamcommunity\.com$/i.test(u.hostname)) return null;
    return u.pathname.match(/\/app\/(\d{1,10})/)?.[1] ?? null;
  } catch {
    return null;
  }
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`steam ${res.status}`);
  return res.json();
}

export async function searchSteam(term: string, wantCurrency: string): Promise<SteamGame[]> {
  const { cc } = region(wantCurrency);
  const data = (await getJson(`${API}/storesearch/?term=${encodeURIComponent(term)}&cc=${cc}&l=russian`)) as {
    items?: { id: number; name: string; type?: string; tiny_image?: string; price?: { currency?: string; final?: number } }[];
  };
  return (data.items ?? [])
    .filter((i) => i && typeof i.id === 'number' && typeof i.name === 'string')
    .slice(0, 8)
    .map((i) => ({
      id: i.id,
      name: i.name.slice(0, 80),
      price: i.price?.final ? Math.round(i.price.final / 100) : null,
      currency: i.price?.currency ?? null,
      image: typeof i.tiny_image === 'string' ? i.tiny_image : '',
      url: steamAppUrl(i.id),
    }));
}

export async function steamProduct(id: string, wantCurrency: string): Promise<ProductInfo | null> {
  const { cc } = region(wantCurrency);
  const data = (await getJson(`${API}/appdetails?appids=${id}&cc=${cc}&l=russian&filters=basic,price_overview`)) as Record<
    string,
    { success?: boolean; data?: { name?: string; is_free?: boolean; price_overview?: { currency?: string; final?: number } } }
  >;
  const app = data[id];
  if (!app?.success || !app.data?.name) return null;
  const po = app.data.price_overview;
  return {
    title: app.data.name.slice(0, 80),
    price: po?.final ? Math.round(po.final / 100) : null,
    currency: po?.currency ?? null,
    source: 'page',
  };
}
