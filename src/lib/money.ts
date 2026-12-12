import { CURRENCIES, type Currency } from './types';

export const CURRENCY_SYMBOL: Record<Currency, string> = {
  KZT: '₸',
  RUB: '₽',
  USD: '$',
  EUR: '€',
};

export const DEFAULT_CURRENCY: Currency = 'KZT';

export function isCurrency(value: unknown): value is Currency {
  return typeof value === 'string' && (CURRENCIES as readonly string[]).includes(value);
}

/** 150000 KZT → «150 000 ₸», 12.5 USD → «$12.50». */
export function formatMoney(value: number, currency: Currency, locale = 'ru-RU'): string {
  const digits = currency === 'KZT' || currency === 'RUB' ? 0 : Math.abs(value % 1) > 0.001 ? 2 : 0;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    }).format(value);
  } catch {
    return `${Math.round(value)} ${CURRENCY_SYMBOL[currency]}`;
  }
}

/** Красивое округление для кнопок: шаг — половина старшего разряда (37 500 → 40 000, 12 → 10). */
export function roundNice(value: number): number {
  if (value <= 0) return 0;
  if (value < 10) return Math.max(1, Math.round(value));
  const step = Math.pow(10, Math.floor(Math.log10(value))) / 2;
  return Math.max(step, Math.round(value / step) * step);
}
