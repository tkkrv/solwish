'use client';

/**
 * Свои переводы друг запоминает в браузере: после перезагрузки страницы он видит,
 * что его «Я перевёл(а)» учтено и ждёт подтверждения (или уже подтверждено).
 */
export interface MyGift {
  id: string;
  amount: number;
  itemId: string | null;
  at: string;
}

const key = (wishId: string) => `solwish_gifts_${wishId}`;

export function loadMyGifts(wishId: string): MyGift[] {
  try {
    const data = JSON.parse(localStorage.getItem(key(wishId)) || '[]');
    return Array.isArray(data) ? data.filter((g) => g && typeof g.id === 'string' && typeof g.amount === 'number') : [];
  } catch {
    return [];
  }
}

export function saveMyGift(wishId: string, gift: MyGift) {
  try {
    const list = [gift, ...loadMyGifts(wishId).filter((g) => g.id !== gift.id)].slice(0, 10);
    localStorage.setItem(key(wishId), JSON.stringify(list));
  } catch {
    // приватный режим — просто не покажем напоминание
  }
}
