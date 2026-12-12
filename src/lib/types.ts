export const CURRENCIES = ['KZT', 'RUB', 'USD', 'EUR'] as const;
export type Currency = (typeof CURRENCIES)[number];

export interface WishItem {
  id: string;
  title: string;
  /** Цена / цель в валюте вишлиста. */
  goal: number;
  /** Ссылка на товар (Kaspi Магазин, Wildberries, Ozon…), необязательно. */
  url?: string;
}

/** Куда друзья переводят деньги. Всё необязательно, но хотя бы одно поле должно быть. */
export interface Payout {
  /** Номер телефона для перевода (поле называется kaspi по историческим причинам). */
  kaspi?: string;
  /** Банки / СБП, через которые принимаются переводы по номеру. */
  banks?: string[];
  card?: string;
  holder?: string;
  note?: string;
}

export interface Wish {
  id: string;
  title: string;
  description: string;
  /** Путь к пресету (/covers/*.jpg) или https-ссылка. */
  iconUrl: string;
  /** Для кого сбор (имя получателя). */
  creatorName: string;
  createdAt: string | null;
  /** YYYY-MM-DD */
  eventDate: string | null;
  currency: Currency;
  /** Цель в валюте вишлиста. */
  goal: number;
  items: WishItem[];
  /** Закрыт вручную владельцем или автоматически (см. autoClosed). */
  closed: boolean;
  /** Закрыт автоматически: событие давно прошло (или вишлист без даты слишком старый). */
  autoClosed: boolean;
  payout: Payout;
}

/** Вишлист с данными владельца — только для сервера и страниц управления. */
export interface OwnedWish extends Wish {
  ownerId: string | null;
}

export type ContributionStatus = 'pending' | 'confirmed' | 'rejected';

/** Подарок-перевод: «Я перевёл» + открытка. */
export interface Contribution {
  id: string;
  wishId: string;
  itemId: string | null;
  amount: number;
  currency: Currency;
  from: string;
  msg: string;
  anonymous: boolean;
  /** Общий подарок: сколько человек скинулось через организатора (null — подарок от одного). */
  groupSize: number | null;
  status: ContributionStatus;
  createdAt: string;
  /** Текст скрыт модерацией (грубые слова или ссылки). */
  hidden?: boolean;
}

/** Публичная сводка: подтверждённые подарки + число ожидающих подтверждения. */
export interface ContributionsSummary {
  gifts: Contribution[];
  /** Сумма подтверждённых подарков. */
  total: number;
  /** Собрано по каждому подарку — для полосок прогресса (суммы отдельных людей наружу не отдаём). */
  perItem?: Record<string, number>;
  /** В публичном ответе суммы отдельных подарков скрыты (amount = 0). */
  amountsHidden?: boolean;
  count: number;
  pending: number;
}

/** Бронь подарка из списка. Имя видно всем, токен — только тому, кто бронировал. */
export interface Reservation {
  itemId: string;
  name: string;
  createdAt: string;
}

export interface GreetingCard {
  id: string;
  wishId: string;
  wishTitle: string;
  recipient: string;
  from: string;
  msg: string;
  anonymous: boolean;
  amount: number;
  currency: Currency;
  createdAt: string;
  hidden?: boolean;
}
