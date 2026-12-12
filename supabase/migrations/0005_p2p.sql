-- SolWish 0.7: без блокчейна. Друзья переводят деньги напрямую получателю (Kaspi, карта),
-- отмечают «Я перевёл», получатель подтверждает. Владелец вишлиста входит по почте (Supabase Auth).
-- Запуск после 0004: Supabase Dashboard → SQL Editor → Run. Повторный запуск безопасен.

begin;

-- Вишлисты: кошелёк больше не обязателен, цель — в валюте вишлиста (goal_fiat + goal_currency).
alter table public.wishes alter column recipient_wallet drop not null;
alter table public.wishes alter column amount_sol drop not null;
alter table public.wishes drop constraint if exists wishes_amount_sol_check;

-- Владелец — пользователь Supabase Auth (вход по почте).
alter table public.wishes
  add column if not exists owner_id uuid references auth.users (id) on delete set null,
  -- Куда переводить: {"kaspi":"+7 7xx…","card":"4400 …","holder":"Айнура К.","note":"…"}
  add column if not exists payout jsonb
    check (payout is null or jsonb_typeof(payout) = 'object');
create index if not exists wishes_owner_id_idx on public.wishes (owner_id);

-- Подарки: отметки «Я перевёл». В прогресс идут только подтверждённые получателем.
create table if not exists public.contributions (
  id          uuid primary key default gen_random_uuid(),
  wish_id     text not null references public.wishes (id) on delete cascade,
  item_id     text,
  amount      numeric(20, 2) not null check (amount > 0),
  currency    text not null check (currency in ('KZT', 'RUB', 'USD', 'EUR')),
  from_name   text not null default '' check (char_length(from_name) <= 32),
  message     text not null default '' check (char_length(message) <= 300),
  anonymous   boolean not null default false,
  status      text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create index if not exists contributions_wish_idx on public.contributions (wish_id, status, created_at desc);

-- Бронь подарка из списка («Я дарю это»), чтобы никто не купил второй такой же.
create table if not exists public.reservations (
  wish_id     text not null references public.wishes (id) on delete cascade,
  item_id     text not null,
  name        text not null default '' check (char_length(name) <= 32),
  -- Секрет для отмены брони (хранится у того, кто бронировал).
  token       text not null,
  created_at  timestamptz not null default now(),
  primary key (wish_id, item_id)
);

-- Telegram: теперь привязка к пользователю, а не к кошельку.
alter table public.telegram_links add column if not exists user_id uuid references auth.users (id) on delete cascade;
-- Сначала снимаем первичный ключ (wallet в нём не может быть пустым), потом NOT NULL.
alter table public.telegram_links drop constraint if exists telegram_links_pkey;
alter table public.telegram_links drop constraint if exists telegram_links_wallet_check;
alter table public.telegram_links alter column wallet drop not null;
create unique index if not exists telegram_links_user_idx on public.telegram_links (user_id) where user_id is not null;
alter table public.telegram_link_tokens add column if not exists user_id uuid;
alter table public.telegram_link_tokens alter column wallet drop not null;

-- Всё читает и пишет только сервер (service_role обходит RLS).
alter table public.contributions enable row level security;
alter table public.reservations enable row level security;

commit;
