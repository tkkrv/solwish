import { fmt, type Dictionary } from '@/i18n';
import { LIMITS, POLICY } from '../config';

/** Ошибка API с кодом (`error`) и списком полей (`fields`). */
export class ApiError extends Error {
  status: number;
  fields: string[];
  reason?: string;
  constructor(code: string, status: number, fields: string[] = [], reason?: string) {
    super(code);
    this.status = status;
    this.fields = fields;
    this.reason = reason;
  }
}

/** Переводит коды ошибок нашего API в понятный текст. */
export function humanizeError(err: unknown, t: Dictionary): string {
  const e = err as ApiError | Error | undefined;
  const msg = (e?.message || '').toLowerCase();
  const reason = (e as ApiError)?.reason;
  if (/moderation/.test(msg)) return t.errors.moderation;
  if (/rate_limited|429/.test(msg)) return t.errors.rateLimited;
  if (/db_not_configured/.test(msg)) return t.errors.dbNotConfigured;
  if (/unauthorized/.test(msg)) return t.errors.unauthorized;
  if (/already_reserved/.test(msg)) return t.wish.alreadyReserved;
  if (/limit_reached/.test(msg)) return fmt(t.errors.limitReached, { max: POLICY.maxOpenWishes });
  if (/forbidden/.test(msg)) return reason === 'closed' ? t.errors.closed : t.errors.forbidden;
  if (/invalid_amount/.test(msg)) return fmt(t.errors.invalidAmount, { min: LIMITS.minGift, max: LIMITS.maxGift });
  if (/invalid_input/.test(msg)) return t.errors.invalidInput;
  if (/not_found/.test(msg)) return t.errors.notFound;
  return t.errors.generic;
}

/** fetch → JSON; при ошибке бросает ApiError с кодом API в message. */
export async function fetchJson<T>(
  input: string,
  init?: RequestInit,
  fetcher: (input: string, init?: RequestInit) => Promise<Response> = fetch
): Promise<T> {
  const res = await fetcher(input, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      (data && (data.error || data.message)) || `http_${res.status}`,
      res.status,
      Array.isArray(data?.fields) ? data.fields : [],
      data?.reason
    );
  }
  return data as T;
}

export const jsonBody = (body: unknown): RequestInit => ({
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
