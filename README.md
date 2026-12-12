# SolWish

> Flowers fade. SolWish stays.
> Wishlists you share with one link: friends reserve a gift or chip in by direct transfer, and leave a greeting card.

**Status:** live at [solwish.com](https://solwish.com) (see [the demo](https://solwish.com/demo)). Built in Aktobe, Kazakhstan. UI in Russian, Kazakh and English.

## How it works

1. **The owner signs in by email** (one-time code, Supabase Auth) and creates a wishlist: a list of gifts with prices and shop links (or one goal), currency (₸ by default, ₽ / $ / €), event date, cover and **where to send money** — a Kaspi phone number, a card number, the recipient's name and/or a free-text instruction.
2. **Friends open the link** — no account needed. They can:
   - **reserve a gift** («Я дарю это») so nobody buys a duplicate; a secret token in their browser lets them cancel it;
   - **chip in**: choose the amount and write a card (optional AI helper), see the payment details with copy buttons, transfer in their own banking app, then tap «Я перевёл(а)».
3. **The owner confirms** on the manage page (or from a Telegram notification) once the money has arrived. Only confirmed gifts count toward the progress bar and appear on the wall of cards.

SolWish never receives or holds money: there is no acquiring, transfers go directly from friend to recipient.

Because banks watch frequent transfers from many different people (in Kazakhstan banks report to the tax office at 100+ senders a month for three months in a row), the product helps keep transfers few and explainable:

- a ready **transfer comment** («Подарок: …») with a copy button;
- **joint gifts**: one organizer collects from friends and sends one transfer (with a ready message for the group chat);
- a **gift report** for the owner — printable / PDF and CSV;
- a **warning** when the owner has 70+ different senders in 30 days;
- reservations are promoted over money transfers;
- **anti-abuse**: wishlists close automatically 14 days after the event (180 days without a date), max 10 open wishlists per account, a “Report a problem” link.

## Pages

| Route | What |
| --- | --- |
| `/create` | Create a wishlist (sign-in required) |
| `/w/<id>` | Public wishlist: progress, wishes with reservations, gift flow, wall of cards |
| `/w/<id>/manage` | Owner: confirm / decline transfers, clear reservations, edit, close, delete |
| `/my` | Owner's wishlists with stats and pending counts, Telegram notifications |
| `/w/<id>/report` | Owner: printable gift report (save as PDF) |
| `/card/<id>` | A greeting card page + 1080×1920 image for Stories |
| `/demo` | The friend's view with sample data; nothing is saved |
| `/pricing`, `/terms`, `/privacy` | Pricing (free; premium via Telegram Stars is planned), legal |

## Tech

Next.js 16 (App Router), React 19, Tailwind CSS 3, Supabase (Postgres + Auth), zod, `next/og` for share images, optional OpenAI-compatible API for the greeting helper and moderation, Telegram Bot API for notifications.

The browser uses Supabase only for sign-in. All data goes through the site's API; the server checks the user's access token (`Authorization: Bearer …`) and talks to Postgres with the service-role key.

## Run locally

```bash
npm install
cp .env.example .env.local     # Supabase URL, anon key, service_role key
npm run dev                    # http://localhost:3000
```

Database: run the files in [`supabase/migrations`](supabase/migrations) in order (0001 → 0006) in the Supabase SQL editor.

Supabase Auth: enable the Email provider, add the site URL to **Authentication → URL Configuration**, and put `{{ .Token }}` into the Magic Link email template so users get a code (the link in the same email also works). Set up custom SMTP before launch — the built-in mailer sends only a few emails per hour.

Checks:

```bash
npm run typecheck
npm run lint
npm run build
```

## Project structure

```
src/app              pages and route handlers
  api/wishes         wishlists, contributions («Я перевёл»), reservations
  api/my, telegram   owner's wishlists, Telegram link and webhook
  w/[id], card/[id]  public pages, OG images, poster, Stories image
src/components       UI: auth/*, wish/*, ui/*, header, footer
src/i18n             ru / kk / en dictionaries
src/lib              config, validation (zod), money, progress
  server/*           Supabase, auth, wishes, contributions, Telegram, AI
  client/*           Supabase auth client, API errors, reservations
supabase/            SQL migrations
```

## Security notes

- Payment details are public to anyone with the link; wishlist pages are `noindex`.
- Only the owner (by Supabase user id) can edit, confirm gifts or see hidden giver names.
- All input is validated on the server (zod) and checked by a word/link filter (+ AI moderation when enabled).
- Rate limiting is in-memory per instance; move to Upstash / Vercel KV under real load.

## Roadmap

- Telegram Mini App and payments for premium extras with Telegram Stars
- AI wishlists from one phrase
- Business: office gift collections and events
