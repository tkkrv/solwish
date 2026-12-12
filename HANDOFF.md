# SolWish — handoff notes

State of the project for the next working session (December 2026). Read `AGENTS.md` too: Next.js 16 has breaking changes — check `node_modules/next/dist/docs` before writing code.

## Product decisions (from the owner, Azamat)

- **No blockchain.** Solana was removed completely (wallets, Blinks, gift links, on-chain cards). Market: Kazakhstan first, then CIS. The idea is a KakaoTalk-like gifting/wishlist platform.
- **No acquiring for now.** P2P model: friends transfer directly to the recipient (Kaspi by phone, card, or a text instruction), tap «Я перевёл(а)»; the owner confirms («Деньги пришли»). Only confirmed gifts count toward progress and appear on the wall. SolWish never touches money.
- **Owner signs in by email** (Supabase Auth). Friends need no account.
- **Currency:** ₸ (KZT) by default, also RUB, USD, EUR — per wishlist.
- **Reservations** «Я дарю это» prevent duplicate gifts (secret cancel token kept in the giver's browser).
- **Bank-monitoring risk** (frequent transfers from many people): KZ banks report to the tax office at 100+ distinct senders/month for 3 months in a row (12 MRP total). Mitigations shipped: transfer comment, joint gifts via an organizer, printable/CSV gift report, owner warning at 70+ senders in 30 days, reservation hint, auto-close (14 days after the event / 180 days without a date), max 10 open wishlists, report link. Thresholds live in `src/lib/config.ts` (`POLICY`). The owner said: keep all of them, drop what turns out unused.
- **Monetization later:** premium extras paid with Telegram Stars; business requests via `/pricing`. Coffee-shop ideas are on hold.
- Language of communication with the owner: Russian. UI: ru / kk / en (`src/i18n`, `en.ts` defines the keys).

## Where things are

- GitHub: `tkkrv/solwish` (public). `main` = old Solana version, live at solwish.com. **`p2p` = new version** (commits «SolWish 0.7: P2P wishlists without Solana» and «Fewer, explainable transfers…»), Vercel preview `solwish-git-p2p-solwish.vercel.app`.
- Vercel project `solwish`; `www.solwish.com` and `solwish-beta.vercel.app` redirect to `solwish.com`.
- Supabase project `solwish` (the old Colosseum project `SolWishjbs` is not used).
- Local folder on the owner's PC: `C:\Users\aitol\solwish` (Git Bash). Never commit `.env.local`.

## UX flow (December 2026 simplification)

- **Create:** the form is open without sign-in; the draft is kept in `localStorage` (`solwish_create_draft`). Email is asked only after «Создать вишлист»; after sign-in (code or link in the same browser) the wishlist is created automatically. Date, story and cover are under «Дополнительно».
- **Product link autofill:** pasting a link into a gift fills empty name/price via `GET /api/product?url=` (`src/lib/server/product.ts`: SSRF guard, 6 s timeout, 1.5 MB cap; parser `src/lib/product-parse.ts`: JSON-LD Product, og/product:price meta, microdata, fallback name from the URL). Price is filled only if the store currency matches the wishlist currency (or is unknown). Not verified against live Kaspi (blocked from the dev sandbox) — Kaspi may block server requests; then only the name from the URL is filled.
- **Store coverage (checked live from a datacenter IP, Dec 2026):** name + price — Kaspi, Ozon.kz (discounted price), Sulpak, Flip, Marwin, Steam. Blocked by anti-bot pages (only the name from the URL, if the URL has one) — Gold Apple, Mechta, DNS, Alser, Lamoda, Yandex Market, Amazon, Wildberries (card.wb.ru also 403). We do not bypass anti-bot protection.
- **Steam:** «Игра из Steam» in the gift editor searches `GET /api/steam/search?q=&currency=` (store API `storesearch`, region by wishlist currency: KZT→kz, RUB→ru, USD→us, EUR→de); a Steam link uses `appdetails`. Prices are the current (sale) price.
- **Payout = phone number first.** `payout.kaspi` now means «phone number for transfers» (name kept to avoid a migration); `payout.banks` (optional, ids from `src/lib/banks.ts`: Kaspi, Halyk, Freedom, Jusan, ForteBank, Bereke, BCC, Home Credit, СБП) shows friends where the number receives transfers. Phones: +7 and 10 digits (KZ/RU), or any `+country` number with 8–15 digits. Card and free-text instructions are under «Другие способы».
- **Friend:** one «Подарить» button per item → «Куплю сам(а)» (reservation) or «Переведу деньги» (transfer panel with the item and its remaining amount preselected). The transfer is one screen: item, amount, payout details with copy buttons, name, card, «Я перевёл(а) · сумма». Joint gift / hide name are under «Ещё».
- **Ready screen:** «Отправить друзьям» (system share) + copy link; messengers, QR and poster under «Ещё способы».

## Data model (see `supabase/migrations`)

- `wishes`: `goal_currency` + `goal_fiat`, `items` jsonb (`{id:"i1",title,goal,url?}`), `payout` jsonb (`{kaspi,card,holder,note}`), `owner_id` → `auth.users`, `closed`, `event_date`. Legacy columns `amount_sol`, `recipient_wallet`, `creator_wallet` are nullable leftovers.
- `contributions` (0005): «Я перевёл» marks, `status` pending/confirmed/rejected, `anonymous` (name hidden publicly, visible to the owner), `group_size` (0006).
- `reservations` (0005): pk `(wish_id, item_id)`, `token`.
- `telegram_links` / `telegram_link_tokens`: now by `user_id`.
- Old SOL wishlists in the DB have no owner and show wrong amounts — test data, delete manually.

## Auth

Browser `supabase-js` (implicit flow, `detectSessionInUrl`) only for sign-in; API calls send `Authorization: Bearer <access_token>`; server checks with `auth.getUser(token)` (`src/lib/server/auth.ts`), DB access with the service-role key. Without custom SMTP Supabase sends links only (no `{{ .Token }}` codes) and very few emails per hour.

## Status / next steps

1. [done] Owner checked sign-in on the preview (works; the link must be opened in the same browser).
2. [ ] Owner tests the full flow on the preview: create → reserve → give → confirm → report.
3. [ ] Run migrations 0005 and 0006 in Supabase if not yet (0005 must run before 0006).
4. [ ] Custom SMTP (suggested: Resend, domain solwish.com) → then add `{{ .Token }}` to the Magic Link and Confirm signup templates.
5. [ ] Merge `p2p` → `main` (production). After that Telegram linking works (the bot webhook points to solwish.com).
6. [ ] **Telegram phase:** Mini App, notifications with confirm buttons, Stars for premium.
7. Before public launch: legal texts review (`src/content/legal.ts`), persistent rate limiting (Upstash / Vercel KV).

## Environment variables

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL`, Telegram (`TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, `CRON_SECRET`, `TELEGRAM_ADMIN_CHAT_ID`), optional AI (`AI_API_URL`, `AI_API_KEY`, `AI_MODEL`), `NEXT_PUBLIC_CONTACT_EMAIL`. See `.env.example`. Never paste secrets into chat.

## Checks

`npm run typecheck` (= `next typegen && tsc --noEmit`), `npm run lint`, `npm run build`. Unit: `node --experimental-strip-types tests/unit/product-parse.test.ts`. End-to-end tests with a local Postgres and a mock Supabase: `tests/e2e/README.md`.
