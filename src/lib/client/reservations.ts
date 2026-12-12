'use client';

/** Токены броней «Я дарю это» хранятся в браузере того, кто бронировал (чтобы он мог отменить). */
const key = (wishId: string) => `solwish_res_${wishId}`;

export function loadTokens(wishId: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(key(wishId));
    const data = raw ? JSON.parse(raw) : {};
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

export function saveToken(wishId: string, itemId: string, token: string | null) {
  try {
    const all = loadTokens(wishId);
    if (token) all[itemId] = token;
    else delete all[itemId];
    localStorage.setItem(key(wishId), JSON.stringify(all));
  } catch {
    // приватный режим — бронь всё равно создана, просто отменить её сможет только владелец
  }
}
