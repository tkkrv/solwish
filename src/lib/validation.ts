import { z } from 'zod';
import { PHONE_BANK_IDS, type PhoneBankId } from './banks';
import { LIMITS } from './config';
import { COVER_PRESETS } from './covers';
import { CURRENCIES } from './types';

const coverUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => COVER_PRESETS.some((c) => c.path === v) || /^https:\/\/[^\s]+$/i.test(v), {
    message: 'invalid_cover',
  });

/** Дата события: YYYY-MM-DD, не раньше вчера и не позже чем через 2 года. */
const eventDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const t = Date.parse(`${v}T00:00:00Z`);
    if (Number.isNaN(t)) return false;
    const day = 86_400_000;
    return t >= Date.now() - 2 * day && t <= Date.now() + 731 * day;
  }, 'invalid_date');

const optionalUrl = z
  .string()
  .trim()
  .max(LIMITS.urlMax)
  .refine((v) => v === '' || /^https?:\/\/[^\s]+$/i.test(v), 'invalid_url')
  .optional()
  .transform((v) => v || undefined);

const itemSchema = z.object({
  title: z.string().trim().min(1).max(LIMITS.itemTitleMax),
  goal: z.coerce.number().finite().positive(),
  url: optionalUrl,
});

/** Номер Kaspi: +7 и 10 цифр (пробелы, скобки и дефисы допускаются). */
export function normalizePhone(v: string): string | null {
  const digits = v.replace(/\D/g, '');
  const intl = v.trim().startsWith('+');
  // Казахстан и Россия: +7 и 10 цифр (можно с 8 в начале или без кода).
  if (!intl || digits.startsWith('7')) {
    const d = digits.length === 11 && (digits.startsWith('8') || digits.startsWith('7')) ? digits.slice(1) : digits;
    if (d.length === 10) return `+7 ${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8)}`;
    if (!intl) return null;
  }
  // Другие страны: +код страны и номер, всего 8–15 цифр.
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
}

/** Номер карты: 16–19 цифр, показываем группами по 4. */
export function normalizeCard(v: string): string | null {
  const digits = v.replace(/\D/g, '');
  return digits.length >= 16 && digits.length <= 19 ? digits.replace(/(\d{4})(?=\d)/g, '$1 ') : null;
}

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined);

/** Куда переводить. Хотя бы один способ: номер телефона, карта или текстовая инструкция. */
export const payoutSchema = z
  .object({
    kaspi: text(LIMITS.payoutMax),
    card: text(LIMITS.payoutMax),
    holder: text(LIMITS.nameMax * 2),
    note: text(LIMITS.noteMax),
    banks: z.array(z.enum(PHONE_BANK_IDS as [PhoneBankId, ...PhoneBankId[]])).max(PHONE_BANK_IDS.length).optional(),
  })
  .transform((p, ctx) => {
    const out: { kaspi?: string; card?: string; holder?: string; note?: string; banks?: string[] } = {};
    if (p.kaspi) {
      const n = normalizePhone(p.kaspi);
      if (!n) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['kaspi'], message: 'invalid_phone' });
      else out.kaspi = n;
      if (p.banks?.length) out.banks = [...new Set(p.banks)];
    }
    if (p.card) {
      const n = normalizeCard(p.card);
      if (!n) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['card'], message: 'invalid_card' });
      else out.card = n;
    }
    if (p.holder) out.holder = p.holder;
    if (p.note) out.note = p.note;
    if (!out.kaspi && !out.card && !out.note) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['kaspi'], message: 'payout_required' });
    }
    return out;
  });

export function goalLimits() {
  return { min: LIMITS.minGoal, max: LIMITS.maxGoal };
}

/** Тело запроса на создание вишлиста (владелец — вошедший пользователь). */
export const createWishSchema = z
  .object({
    title: z.string().trim().min(2).max(LIMITS.titleMax),
    description: z.string().trim().max(LIMITS.descriptionMax).optional().default(''),
    currency: z.enum(CURRENCIES).default('KZT'),
    /** Цель. При наличии items игнорируется (цель = сумма пунктов). */
    goal: z.coerce.number().finite().positive().optional(),
    items: z.array(itemSchema).max(LIMITS.itemsMax).optional(),
    iconUrl: coverUrl.optional(),
    creatorName: z.string().trim().min(1).max(LIMITS.nameMax),
    eventDate: eventDate.optional().nullable(),
    payout: payoutSchema,
  })
  .superRefine((v, ctx) => {
    const total = v.items?.length ? v.items.reduce((s, i) => s + i.goal, 0) : v.goal;
    const { min, max } = goalLimits();
    if (!total || total < min || total > max) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['goal'], message: 'invalid_goal' });
    }
  });

export type CreateWishInput = z.infer<typeof createWishSchema>;

/** Изменение вишлиста владельцем. */
export const updateWishSchema = z.object({
  title: z.string().trim().min(2).max(LIMITS.titleMax).optional(),
  description: z.string().trim().max(LIMITS.descriptionMax).optional(),
  creatorName: z.string().trim().min(1).max(LIMITS.nameMax).optional(),
  iconUrl: coverUrl.optional(),
  eventDate: eventDate.nullable().optional(),
  closed: z.boolean().optional(),
  /** Новый список желаний (id существующих пунктов сохраняются — на них ссылаются подарки и брони). */
  items: z
    .array(itemSchema.extend({ id: z.string().regex(/^i\d{1,3}$/).optional() }))
    .max(LIMITS.itemsMax)
    .optional(),
  /** Новая цель для вишлиста без списка. */
  goal: z.coerce.number().finite().positive().optional(),
  payout: payoutSchema.optional(),
});
export type UpdateWishInput = z.infer<typeof updateWishSchema>;

/** «Я перевёл»: отметка друга о переводе + открытка. */
export const contributionSchema = z.object({
  amount: z.coerce.number().finite().min(LIMITS.minGift).max(LIMITS.maxGift),
  itemId: z
    .string()
    .regex(/^i\d{1,3}$/)
    .nullable()
    .optional(),
  from: z.string().trim().max(LIMITS.nameMax).optional().default(''),
  message: z.string().trim().max(LIMITS.messageMax).optional().default(''),
  anonymous: z.boolean().optional().default(false),
  /** Общий подарок через организатора: сколько человек скинулось. */
  groupSize: z.coerce.number().int().min(2).max(LIMITS.groupMax).nullable().optional(),
});

export const reservationSchema = z.object({
  itemId: z.string().regex(/^i\d{1,3}$/),
  name: z.string().trim().min(1).max(LIMITS.nameMax),
});

export const wishIdSchema = z.string().regex(/^wish_[A-Za-z0-9_-]{5,32}$/);
export const uuidSchema = z.string().uuid();
