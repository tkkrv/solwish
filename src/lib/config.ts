export const APP_NAME = 'SolWish';
export const TELEGRAM_BOT_URL = 'https://t.me/Sol_Wish_bot';
/** Почта для пользователей (страницы «Условия», «Конфиденциальность», «О проекте»). */
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'support@solwish.com';
/** Почта основателя: партнёрства и инвесторы. */
export const FOUNDER_EMAIL = process.env.NEXT_PUBLIC_FOUNDER_EMAIL || 'founder@solwish.com';

/** Лимиты, которые проверяются и в форме, и на сервере. */
export const LIMITS = {
  titleMax: 80,
  descriptionMax: 500,
  nameMax: 24,
  messageMax: 300,
  itemsMax: 12,
  itemTitleMax: 60,
  urlMax: 500,
  minGoal: 1,
  maxGoal: 1_000_000_000,
  minGift: 1,
  maxGift: 100_000_000,
  payoutMax: 60,
  noteMax: 200,
} as const;

/** Абсолютный URL (нужен для OG-картинок). */
export function absoluteUrl(pathOrUrl: string, origin: string) {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return new URL(pathOrUrl, origin).toString();
}
